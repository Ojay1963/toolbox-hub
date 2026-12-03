import { readScreenshotResponse } from "@/lib/server/screenshot-response";
import { buildMobileReport } from "@/lib/server/mobile-report";
import "server-only";

import { Buffer } from "node:buffer";
import { lookup, resolve4, resolve6, resolveCaa, resolveCname, resolveMx, resolveNs, resolveSoa, resolveSrv, resolveTxt } from "node:dns/promises";
import { isIP } from "node:net";

type JsonRecord = Record<string, unknown>;
type ApiSuccess<T> = { ok: true; data: T };
type ApiFailure = { ok: false; error: string; code: string };
type UploadedFileOptions = {
  label?: string;
  allowedMimeTypes?: string[];
  allowedExtensions?: string[];
  maxBytes?: number;
};
type RateLimitOptions = {
  key: string;
  windowMs: number;
  maxRequests: number;
  message?: string;
};
type FetchTimeoutOptions = RequestInit & {
  timeoutMs?: number;
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
};
type MammothModule = typeof import("mammoth");
type DocxModule = typeof import("docx");
type PdfLibModule = typeof import("pdf-lib");

const blockedHostnames = new Set(["localhost", "localhost.localdomain"]);
const blockedHostnameSuffixes = [".localhost", ".local", ".internal", ".home", ".home.arpa"];
const MAX_PUBLIC_FILE_BYTES = 25 * 1024 * 1024;
const DEFAULT_FETCH_TIMEOUT_MS = 12_000;
const RATE_LIMIT_TIMEOUT_MS = 5_000;

let mammothPromise: Promise<MammothModule> | null = null;
let docxPromise: Promise<DocxModule> | null = null;
let pdfLibPromise: Promise<PdfLibModule> | null = null;

function getMammoth() {
  if (!mammothPromise) {
    mammothPromise = import("mammoth");
  }
  return mammothPromise;
}

function getDocx() {
  if (!docxPromise) {
    docxPromise = import("docx");
  }
  return docxPromise;
}

function getPdfLib() {
  if (!pdfLibPromise) {
    pdfLibPromise = import("pdf-lib");
  }
  return pdfLibPromise;
}

class SimpleDOMMatrix {
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;

  constructor(init?: number[] | { a?: number; b?: number; c?: number; d?: number; e?: number; f?: number }) {
    if (Array.isArray(init)) {
      if (init.length >= 6) {
        [this.a, this.b, this.c, this.d, this.e, this.f] = init;
      }
    } else if (init && typeof init === "object") {
      this.a = init.a ?? this.a;
      this.b = init.b ?? this.b;
      this.c = init.c ?? this.c;
      this.d = init.d ?? this.d;
      this.e = init.e ?? this.e;
      this.f = init.f ?? this.f;
    }
  }

  multiplySelf(other: SimpleDOMMatrix) {
    const a = this.a * other.a + this.c * other.b;
    const b = this.b * other.a + this.d * other.b;
    const c = this.a * other.c + this.c * other.d;
    const d = this.b * other.c + this.d * other.d;
    const e = this.a * other.e + this.c * other.f + this.e;
    const f = this.b * other.e + this.d * other.f + this.f;

    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    this.e = e;
    this.f = f;
    return this;
  }

  preMultiplySelf(other: SimpleDOMMatrix) {
    const matrix = new SimpleDOMMatrix([other.a, other.b, other.c, other.d, other.e, other.f]);
    matrix.multiplySelf(this);
    this.a = matrix.a;
    this.b = matrix.b;
    this.c = matrix.c;
    this.d = matrix.d;
    this.e = matrix.e;
    this.f = matrix.f;
    return this;
  }

  translate(tx = 0, ty = 0) {
    return this.multiplySelf(new SimpleDOMMatrix([1, 0, 0, 1, tx, ty]));
  }

  scale(scaleX = 1, scaleY = scaleX) {
    return this.multiplySelf(new SimpleDOMMatrix([scaleX, 0, 0, scaleY, 0, 0]));
  }

  invertSelf() {
    const determinant = this.a * this.d - this.b * this.c;
    if (!determinant) {
      this.a = Number.NaN;
      this.b = Number.NaN;
      this.c = Number.NaN;
      this.d = Number.NaN;
      this.e = Number.NaN;
      this.f = Number.NaN;
      return this;
    }

    const a = this.d / determinant;
    const b = -this.b / determinant;
    const c = -this.c / determinant;
    const d = this.a / determinant;
    const e = (this.c * this.f - this.d * this.e) / determinant;
    const f = (this.b * this.e - this.a * this.f) / determinant;

    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    this.e = e;
    this.f = f;
    return this;
  }
}

async function getPdfJs() {
  if (typeof globalThis.DOMMatrix === "undefined") {
    globalThis.DOMMatrix = SimpleDOMMatrix as unknown as typeof DOMMatrix;
  }
  const pdfJsModule = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfJsModule.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return pdfJsModule;
}

export class ToolServiceError extends Error {
  status: number;
  code: string;
  headers?: HeadersInit;
  extra?: JsonRecord;

  constructor(message: string, options?: { status?: number; code?: string; headers?: HeadersInit; extra?: JsonRecord }) {
    super(message);
    this.name = "ToolServiceError";
    this.status = options?.status ?? 400;
    this.code = options?.code ?? "REQUEST_FAILED";
    this.headers = options?.headers;
    this.extra = options?.extra;
  }
}

export function jsonSuccess<T>(data: T, init?: ResponseInit) {
  return Response.json({ ok: true, data } satisfies ApiSuccess<T>, init);
}

export function normalizeHttpUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new ToolServiceError("Enter a valid website URL first.");
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = new URL(withProtocol);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new ToolServiceError("Only HTTP and HTTPS website URLs are supported.");
  }

  return url;
}

export async function normalizePublicHttpUrl(value: string) {
  const url = normalizeHttpUrl(value);
  await assertSafePublicTarget(url);
  return url;
}

export function jsonError(errorOrMessage: unknown, fallbackMessage = "Something went wrong.", status = 400, extra?: JsonRecord) {
  if (errorOrMessage instanceof ToolServiceError) {
    return Response.json(
      {
        ok: false,
        error: errorOrMessage.message,
        code: errorOrMessage.code,
        ...errorOrMessage.extra,
        ...extra,
      } satisfies ApiFailure & JsonRecord,
      { status: errorOrMessage.status, headers: errorOrMessage.headers },
    );
  }

  const message = errorOrMessage instanceof Error ? errorOrMessage.message : fallbackMessage;
  return Response.json(
    { ok: false, error: message || fallbackMessage, code: "REQUEST_FAILED", ...extra } satisfies ApiFailure & JsonRecord,
    { status },
  );
}

export function requireEnvVar(name: string, unavailableMessage: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new ToolServiceError(unavailableMessage, {
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  }
  return value;
}

function getRateLimitBackendConfig() {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();

  if (!url || !token) {
    return null;
  }

  return { url, token };
}

function getClientAddress(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    return cfIp;
  }

  return "unknown";
}

async function incrementDurableRateLimit(key: string, ttlMs: number) {
  const backend = getRateLimitBackendConfig();
  if (!backend) {
    if (process.env.NODE_ENV === "production") {
      throw new ToolServiceError("Rate limiting is not configured on this deployment yet.", {
        status: 503,
        code: "SERVICE_UNAVAILABLE",
      });
    }

    return { count: 1 };
  }

  const response = await fetchWithTimeout(`${backend.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${backend.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", key],
      ["PEXPIRE", key, ttlMs],
    ]),
    timeoutMs: RATE_LIMIT_TIMEOUT_MS,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new ToolServiceError("The rate-limit service is temporarily unavailable.", {
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  }

  const payload = (await response.json()) as Array<{ result?: number | string }>;
  const count = Number(payload[0]?.result ?? 0);
  if (!Number.isFinite(count) || count < 1) {
    throw new ToolServiceError("The rate-limit service returned an unreadable response.", {
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  }

  return { count };
}

export async function enforceRateLimit(request: Request, options: RateLimitOptions) {
  const now = Date.now();
  const bucket = Math.floor(now / options.windowMs);
  const resetAt = (bucket + 1) * options.windowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
  const clientKey = `${options.key}:${getClientAddress(request)}:${bucket}`;
  const { count } = await incrementDurableRateLimit(clientKey, options.windowMs + 5_000);

  if (count > options.maxRequests) {
    throw new ToolServiceError(
      options.message ?? "Too many requests from this connection. Please wait a moment and try again.",
      {
        status: 429,
        code: "RATE_LIMITED",
        headers: {
          "Retry-After": String(retryAfterSeconds),
        },
        extra: {
          retryAfterSeconds,
        },
      },
    );
  }
}

export async function fetchWithTimeout(input: string | URL, init: FetchTimeoutOptions = {}) {
  const controller = new AbortController();
  const timeoutMs = init.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ToolServiceError("That request took too long to complete. Please try again.", {
        status: 504,
        code: "UPSTREAM_TIMEOUT",
      });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function formatByteLimit(maxBytes: number) {
  if (maxBytes >= 1024 * 1024) {
    return `${Math.round((maxBytes / (1024 * 1024)) * 10) / 10} MB`;
  }
  if (maxBytes >= 1024) {
    return `${Math.round(maxBytes / 1024)} KB`;
  }
  return `${maxBytes} bytes`;
}

function hasAllowedExtension(fileName: string, allowedExtensions: string[]) {
  const lowerName = fileName.toLowerCase();
  return allowedExtensions.some((extension) => lowerName.endsWith(extension.toLowerCase()));
}

function isBlockedHostname(hostname: string) {
  const normalized = hostname.trim().toLowerCase();
  return blockedHostnames.has(normalized) || blockedHostnameSuffixes.some((suffix) => normalized.endsWith(suffix));
}

function isPrivateIpv4(address: string) {
  const [a, b] = address.split(".").map((part) => Number(part));
  if ([a, b].some((part) => Number.isNaN(part))) return true;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIpv6(address: string) {
  const normalized = address.toLowerCase();
  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb") ||
    normalized.startsWith("::ffff:127.") ||
    normalized.startsWith("::ffff:10.") ||
    normalized.startsWith("::ffff:192.168.") ||
    normalized.startsWith("::ffff:172.")
  );
}

function assertPublicIpAddress(address: string) {
  const family = isIP(address);
  if (!family) {
    throw new ToolServiceError("Enter a valid public website URL.");
  }

  if ((family === 4 && isPrivateIpv4(address)) || (family === 6 && isPrivateIpv6(address))) {
    throw new ToolServiceError("Private, localhost, and internal network targets are not allowed.", {
      status: 400,
      code: "UNSAFE_TARGET",
    });
  }
}

async function assertSafePublicTarget(url: URL) {
  if (url.username || url.password) {
    throw new ToolServiceError("Authenticated URLs are not allowed.");
  }

  if (isBlockedHostname(url.hostname)) {
    throw new ToolServiceError("Localhost and internal network targets are not allowed.", {
      status: 400,
      code: "UNSAFE_TARGET",
    });
  }

  if (isIP(url.hostname)) {
    assertPublicIpAddress(url.hostname);
    return;
  }

  let resolved;
  try {
    resolved = await lookup(url.hostname, { all: true, verbatim: true });
  } catch {
    throw new ToolServiceError("Enter a valid public website URL.");
  }

  if (!resolved.length) {
    throw new ToolServiceError("Enter a valid public website URL.");
  }

  resolved.forEach((entry) => assertPublicIpAddress(entry.address));
}

export async function readUploadedFile(formData: FormData, fieldName: string, options: UploadedFileOptions = {}) {
  const file = formData.get(fieldName);
  if (!(file instanceof File)) {
    throw new ToolServiceError("Upload a file before running this tool.");
  }

  const label = options.label ?? "file";
  if (!file.size) {
    throw new ToolServiceError(`The uploaded ${label} is empty.`);
  }
  if (file.size > MAX_PUBLIC_FILE_BYTES) {
    throw new ToolServiceError(`The uploaded ${label} is too large for this tool. Keep it under ${formatByteLimit(MAX_PUBLIC_FILE_BYTES)}.`);
  }
  if (options.maxBytes && file.size > options.maxBytes) {
    throw new ToolServiceError(`The uploaded ${label} is too large. Keep it under ${formatByteLimit(options.maxBytes)}.`);
  }
  if (options.allowedMimeTypes?.length && !options.allowedMimeTypes.includes(file.type)) {
    if (!options.allowedExtensions?.length || !hasAllowedExtension(file.name, options.allowedExtensions)) {
      throw new ToolServiceError(`Upload a supported ${label} file.`);
    }
  }
  if (options.allowedExtensions?.length && !hasAllowedExtension(file.name, options.allowedExtensions)) {
    throw new ToolServiceError(`Upload a supported ${label} file.`);
  }

  return file;
}

function splitParagraphs(text: string) {
  return text
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function normalizePdfText(text: string) {
  return text
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/[^\u0020-\u007E\n\r\t]/g, "");
}

function wrapText(
  font: { widthOfTextAtSize: (text: string, size: number) => number },
  text: string,
  fontSize: number,
  maxWidth: number,
) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
      current = next;
      continue;
    }

    if (current) {
      lines.push(current);
      current = word;
      continue;
    }

    lines.push(word);
  }

  if (current) {
    lines.push(current);
  }

  return lines.length ? lines : [""];
}

export async function convertWordToPdf(file: File) {
  const isDocx =
    file.name.toLowerCase().endsWith(".docx") ||
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (!isDocx) {
    throw new ToolServiceError("Upload a DOCX Word document to continue.");
  }

  const mammoth = await getMammoth();
  const result = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
  const rawText = result.value.trim();
  if (!rawText) {
    throw new ToolServiceError("This Word document did not contain readable text for the current PDF export.");
  }
  const safeText = normalizePdfText(rawText).trim();
  if (!safeText) {
    throw new ToolServiceError("This Word document contains text that could not be exported cleanly to PDF.");
  }

  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const titleFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageSize = { width: 595.28, height: 841.89 };
  const margin = 48;
  const bodyFontSize = 11;
  const lineHeight = 16;
  let page = pdf.addPage([pageSize.width, pageSize.height]);
  let cursorY = pageSize.height - margin;

  const ensureSpace = (requiredHeight: number) => {
    if (cursorY - requiredHeight >= margin) {
      return;
    }
    page = pdf.addPage([pageSize.width, pageSize.height]);
    cursorY = pageSize.height - margin;
  };

  const paragraphs = splitParagraphs(safeText);
  paragraphs.forEach((paragraph, index) => {
    const isHeading = paragraph.length < 90 && /^[A-Z0-9\s\-:]+$/.test(paragraph);
    const activeFont = isHeading ? titleFont : font;
    const activeSize = isHeading ? 14 : bodyFontSize;
    const lines = wrapText(activeFont, paragraph, activeSize, pageSize.width - margin * 2);
    ensureSpace(lines.length * lineHeight + lineHeight);

    lines.forEach((line) => {
      page.drawText(line, {
        x: margin,
        y: cursorY,
        font: activeFont,
        size: activeSize,
        color: rgb(0.12, 0.15, 0.19),
      });
      cursorY -= lineHeight;
    });

    cursorY -= index === paragraphs.length - 1 ? 0 : lineHeight * 0.6;
  });

  const bytes = await pdf.save({ useObjectStreams: true });
  return {
    bytes,
    text: safeText,
    name: `${file.name.replace(/\.docx$/i, "")}.pdf`,
  };
}

export async function convertPdfToWord(file: File) {
  if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
    throw new ToolServiceError("Upload a PDF file to continue.");
  }

  const pdfjsLib = await getPdfJs();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pageTexts: string[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const strings = textContent.items
      .map((item) => ("str" in item ? item.str : ""))
      .filter(Boolean);

    pageTexts.push(strings.join(" ").trim());
  }

  const text = pageTexts.filter(Boolean).join("\n\n").trim();
  if (!text) {
    throw new ToolServiceError("No selectable text was found in this PDF. Try the PDF OCR tool for scanned pages.");
  }

  const { Document, Packer, Paragraph, TextRun } = await getDocx();
  const doc = new Document({
    sections: [
      {
        children: splitParagraphs(text).map((paragraph) =>
          new Paragraph({
            children: [new TextRun(paragraph)],
          }),
        ),
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  return {
    bytes: new Uint8Array(buffer),
    text,
    name: `${file.name.replace(/\.pdf$/i, "")}.docx`,
  };
}

// Header values must be Latin-1, so non-ASCII names go in the RFC 5987 filename* parameter.
export function contentDisposition(filename: string) {
  const fallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function assertDocx(file: File) {
  const ok =
    file.name.toLowerCase().endsWith(".docx") ||
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (!ok) throw new ToolServiceError("Upload a .docx Word document to continue.");
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, "");
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function htmlToMarkdown(html: string): string {
  let md = html.replace(/<br\s*\/?>/gi, "\n");
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_m, c: string) => `# ${stripTags(c)}\n\n`);
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_m, c: string) => `## ${stripTags(c)}\n\n`);
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_m, c: string) => `### ${stripTags(c)}\n\n`);
  md = md.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, (_m, c: string) => `#### ${stripTags(c)}\n\n`);
  md = md.replace(/<h5[^>]*>([\s\S]*?)<\/h5>/gi, (_m, c: string) => `##### ${stripTags(c)}\n\n`);
  md = md.replace(/<h6[^>]*>([\s\S]*?)<\/h6>/gi, (_m, c: string) => `###### ${stripTags(c)}\n\n`);
  md = md.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, "**$1**");
  md = md.replace(/<b(?:\s[^>]*)?>([\s\S]*?)<\/b>/gi, "**$1**");
  md = md.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, "_$1_");
  md = md.replace(/<i(?:\s[^>]*)?>([\s\S]*?)<\/i>/gi, "_$1_");
  md = md.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)");
  md = md.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, c: string) => `- ${stripTags(c)}\n`);
  md = md.replace(/<\/?[uo]l[^>]*>/gi, "\n");
  md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_m, c: string) => `${stripTags(c)}\n\n`);
  md = stripTags(md);
  md = decodeHtmlEntities(md);
  return md.replace(/\n{3,}/g, "\n\n").trim();
}

function htmlToBBCode(html: string): string {
  let bb = html.replace(/<br\s*\/?>/gi, "\n");
  bb = bb.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (_m, c: string) => `[b]${stripTags(c)}[/b]\n\n`);
  bb = bb.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, "[b]$1[/b]");
  bb = bb.replace(/<b(?:\s[^>]*)?>([\s\S]*?)<\/b>/gi, "[b]$1[/b]");
  bb = bb.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, "[i]$1[/i]");
  bb = bb.replace(/<i(?:\s[^>]*)?>([\s\S]*?)<\/i>/gi, "[i]$1[/i]");
  bb = bb.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, "[url=$1]$2[/url]");
  bb = bb.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, c: string) => `[*]${stripTags(c)}\n`);
  bb = bb.replace(/<ul[^>]*>/gi, "[list]\n");
  bb = bb.replace(/<\/ul>/gi, "[/list]\n");
  bb = bb.replace(/<ol[^>]*>/gi, "[list=1]\n");
  bb = bb.replace(/<\/ol>/gi, "[/list]\n");
  bb = bb.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_m, c: string) => `${stripTags(c)}\n\n`);
  bb = stripTags(bb);
  bb = decodeHtmlEntities(bb);
  return bb.replace(/\n{3,}/g, "\n\n").trim();
}

function htmlToPlain(html: string): string {
  // Remove all attributes/classes from tags, keep structure only
  const allowed = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "ul", "ol", "strong", "em", "b", "i", "a", "br"]);
  const plain = html.replace(/<(\/?)([a-z0-9]+)\b[^>]*>/gi, (tag, closing: string, name: string) => {
    const tagName = name.toLowerCase();
    if (!allowed.has(tagName)) return "";
    if (closing) return tagName === "br" ? "" : `</${tagName}>`;
    if (tagName === "a") {
      const href = /href="([^"]*)"/i.exec(tag)?.[1];
      return href ? `<a href="${href}">` : "<a>";
    }
    return `<${tagName}>`;
  });
  // Output is still HTML, so entities must stay encoded (decoding would turn "&lt;script&gt;" into markup).
  return plain.trim();
}

function htmlToEmailHtml(html: string): string {
  const styles: Record<string, string> = {
    h1: "font-size:28px;font-weight:bold;margin:16px 0 8px;",
    h2: "font-size:22px;font-weight:bold;margin:14px 0 6px;",
    h3: "font-size:18px;font-weight:bold;margin:12px 0 4px;",
    h4: "font-size:16px;font-weight:bold;margin:10px 0 4px;",
    h5: "font-size:14px;font-weight:bold;margin:8px 0 4px;",
    h6: "font-size:13px;font-weight:bold;margin:8px 0 4px;",
    p: "font-size:14px;line-height:1.6;margin:0 0 12px;",
    li: "font-size:14px;line-height:1.8;",
    a: "color:#1a73e8;text-decoration:underline;",
  };
  let result = html;
  for (const [tag, style] of Object.entries(styles)) {
    result = result.replace(new RegExp(`<${tag}([^>]*)>`, "gi"), `<${tag} style="${style}"$1>`);
  }
  return `<!DOCTYPE html>\n<html>\n<head><meta charset="UTF-8"></head>\n<body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">\n${result}\n</body>\n</html>`;
}

function htmlExtractHeadings(html: string): Array<{level: number; text: string}> {
  const headings: Array<{level: number; text: string}> = [];
  const re = /<h([1-6])[^>]*>([\s\S]*?)<\/h[1-6]>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    headings.push({ level: Number(m[1]), text: decodeHtmlEntities(stripTags(m[2])).trim() });
  }
  return headings;
}

function htmlExtractLinks(html: string): Array<{text: string; url: string}> {
  const links: Array<{text: string; url: string}> = [];
  const re = /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    links.push({ text: decodeHtmlEntities(stripTags(m[2])).trim(), url: decodeHtmlEntities(m[1]) });
  }
  return links;
}

function htmlExtractTables(html: string): string[][] {
  const tables: string[][] = [];
  const tableRe = /<table[^>]*>([\s\S]*?)<\/table>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tableRe.exec(html)) !== null) {
    const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(tm[1])) !== null) {
      const cellRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
      const cells: string[] = [];
      let cm: RegExpExecArray | null;
      while ((cm = cellRe.exec(rm[1])) !== null) {
        cells.push(decodeHtmlEntities(stripTags(cm[1])).trim().replace(/"/g, '""'));
      }
      if (cells.length > 0) tables.push(cells);
    }
  }
  return tables;
}

function htmlToJson(html: string): unknown[] {
  const blocks: unknown[] = [];
  const re = /<(h[1-6]|p|li)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const tag = m[1].toLowerCase();
    const text = decodeHtmlEntities(stripTags(m[2])).trim();
    if (!text) continue;
    if (tag.startsWith("h")) {
      blocks.push({ type: "heading", level: Number(tag[1]), text });
    } else if (tag === "li") {
      blocks.push({ type: "list_item", text });
    } else {
      blocks.push({ type: "paragraph", text });
    }
  }
  return blocks;
}

function computeTextStats(text: string) {
  const words = text.trim() ? text.trim().split(/\s+/) : [];
  const wordCount = words.length;
  const charCount = text.length;
  const charNoSpaces = text.replace(/\s/g, "").length;
  const sentences = text.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim().length > 3);
  const sentenceCount = sentences.length || 1;
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0);
  const paragraphCount = paragraphs.length;
  const avgWordsPerSentence = wordCount > 0 ? Math.round(wordCount / sentenceCount) : 0;
  return { wordCount, charCount, charNoSpaces, sentenceCount, paragraphCount, avgWordsPerSentence };
}

function wordFrequency(text: string): Array<{word: string; count: number}> {
  const stopWords = new Set(["the","a","an","and","or","but","in","on","at","to","for","of","with","by","from","is","are","was","were","be","been","being","have","has","had","do","does","did","will","would","could","should","may","might","must","shall","can","not","no","this","that","these","those","it","its","they","them","their","we","our","you","your","he","she","his","her","as","if","so","than","then","when","where","which","who","what","how","all","any","both","each","few","more","most","other","some","such","i","me","my","up","out","about","into","through","during","before","after","above","below","between","also"]);
  const words = text.toLowerCase().match(/\b[a-z]{3,}\b/g) ?? [];
  const freq: Record<string, number> = {};
  for (const w of words) {
    if (!stopWords.has(w)) freq[w] = (freq[w] ?? 0) + 1;
  }
  return Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 50).map(([word, count]) => ({ word, count }));
}

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  const cleaned = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const m = cleaned.match(/[aeiouy]{1,2}/g);
  return m ? m.length : 1;
}

function fleschReadability(text: string) {
  const sentences = text.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim().length > 3);
  const words = text.trim().split(/\s+/).filter(Boolean);
  const sentenceCount = sentences.length || 1;
  const wordCount = words.length || 1;
  const syllableCount = words.reduce((sum, w) => sum + countSyllables(w), 0);
  const flesch = 206.835 - 1.015 * (wordCount / sentenceCount) - 84.6 * (syllableCount / wordCount);
  const grade = 0.39 * (wordCount / sentenceCount) + 11.8 * (syllableCount / wordCount) - 15.59;
  const score = Math.min(100, Math.max(0, Math.round(flesch * 10) / 10));
  const gradeLevel = Math.max(1, Math.round(grade * 10) / 10);
  let label: string;
  if (score >= 90) label = "Very Easy (5th grade level)";
  else if (score >= 80) label = "Easy (6th grade level)";
  else if (score >= 70) label = "Fairly Easy (7th grade level)";
  else if (score >= 60) label = "Standard (8th–9th grade level)";
  else if (score >= 50) label = "Fairly Difficult (10th–12th grade level)";
  else if (score >= 30) label = "Difficult (College level)";
  else label = "Very Difficult (Professional/Academic)";
  return { score, gradeLevel, label };
}

export async function convertWordToHtml(file: File) {
  const isDocx =
    file.name.toLowerCase().endsWith(".docx") ||
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (!isDocx) {
    throw new ToolServiceError("Upload a .docx Word document to continue.");
  }

  const mammoth = await getMammoth();
  const result = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  const html = result.value.trim();

  if (!html) {
    throw new ToolServiceError("The document appears to be empty or could not be converted.");
  }

  const fullHtml = `<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="UTF-8"><title>Document</title></head>\n<body>\n${html}\n</body>\n</html>`;
  const bytes = new TextEncoder().encode(fullHtml);
  return {
    bytes,
    name: `${file.name.replace(/\.docx$/i, "")}.html`,
  };
}

export async function convertWordToText(file: File) {
  const isDocx =
    file.name.toLowerCase().endsWith(".docx") ||
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (!isDocx) {
    throw new ToolServiceError("Upload a .docx Word document to continue.");
  }

  const mammoth = await getMammoth();
  const result = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
  const text = result.value.trim();

  if (!text) {
    throw new ToolServiceError("The document appears to be empty or contains no extractable text.");
  }

  const bytes = new TextEncoder().encode(text);
  return {
    bytes,
    name: `${file.name.replace(/\.docx$/i, "")}.txt`,
  };
}

export async function convertWordToMarkdown(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!html.trim()) throw new ToolServiceError("The document appears to be empty.");
  const bytes = new TextEncoder().encode(htmlToMarkdown(html));
  return { bytes, name: file.name.replace(/\.docx$/i, ".md") };
}

export async function convertWordToJson(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!html.trim()) throw new ToolServiceError("The document appears to be empty.");
  const blocks = htmlToJson(html);
  if (blocks.length === 0) throw new ToolServiceError("No content blocks could be extracted from this document.");
  const json = JSON.stringify({ document: blocks }, null, 2);
  const bytes = new TextEncoder().encode(json);
  return { bytes, name: file.name.replace(/\.docx$/i, ".json") };
}

export async function convertWordToCsv(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  const rows = htmlExtractTables(html);
  if (rows.length === 0) throw new ToolServiceError("No tables were found in this document.");
  const csv = rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
  const bytes = new TextEncoder().encode(csv);
  return { bytes, name: file.name.replace(/\.docx$/i, ".csv") };
}

export async function convertWordToOutline(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  const headings = htmlExtractHeadings(html);
  if (headings.length === 0) throw new ToolServiceError("No headings were found in this document.");
  const indent = ["", "", "  ", "    ", "      ", "        ", "          "];
  const outline = headings.map((h) => `${indent[h.level] ?? ""}${h.level === 1 ? "" : "• "}${h.text}`).join("\n");
  const bytes = new TextEncoder().encode(outline);
  return { bytes, name: file.name.replace(/\.docx$/i, "-outline.txt") };
}

export async function convertWordToLinkList(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  const links = htmlExtractLinks(html);
  if (links.length === 0) throw new ToolServiceError("No hyperlinks were found in this document.");
  const list = links.map((l, i) => `${i + 1}. ${l.text}\n   ${l.url}`).join("\n\n");
  const bytes = new TextEncoder().encode(list);
  return { bytes, name: file.name.replace(/\.docx$/i, "-links.txt") };
}

export async function convertWordToToc(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  const headings = htmlExtractHeadings(html);
  if (headings.length === 0) throw new ToolServiceError("No headings were found in this document.");
  const indent = ["", "", "  ", "    ", "      ", "        ", "          "];
  const counter = [0, 0, 0, 0, 0, 0, 0];
  const toc = headings.map((h) => {
    counter[h.level] += 1;
    for (let i = h.level + 1; i <= 6; i++) counter[i] = 0;
    const nums = counter.slice(1, h.level + 1).join(".");
    return `${indent[h.level] ?? ""}${nums}  ${h.text}`;
  }).join("\n");
  const bytes = new TextEncoder().encode(`TABLE OF CONTENTS\n${"=".repeat(40)}\n\n${toc}`);
  return { bytes, name: file.name.replace(/\.docx$/i, "-toc.txt") };
}

export async function convertWordToEmailHtml(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!html.trim()) throw new ToolServiceError("The document appears to be empty.");
  const full = htmlToEmailHtml(html);
  const bytes = new TextEncoder().encode(full);
  return { bytes, name: file.name.replace(/\.docx$/i, "-email.html") };
}

export async function convertWordToBBCode(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!html.trim()) throw new ToolServiceError("The document appears to be empty.");
  const bytes = new TextEncoder().encode(htmlToBBCode(html));
  return { bytes, name: file.name.replace(/\.docx$/i, ".txt") };
}

export async function convertWordToPlainHtml(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!html.trim()) throw new ToolServiceError("The document appears to be empty.");
  const clean = htmlToPlain(html);
  const full = `<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="UTF-8"><title>Document</title></head>\n<body>\n${clean}\n</body>\n</html>`;
  const bytes = new TextEncoder().encode(full);
  return { bytes, name: file.name.replace(/\.docx$/i, "-plain.html") };
}

export async function convertWordToStats(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: text } = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!text.trim()) throw new ToolServiceError("The document appears to be empty.");
  const s = computeTextStats(text);
  const report = [
    `DOCUMENT STATISTICS`,
    `${"=".repeat(40)}`,
    `File: ${file.name}`,
    ``,
    `Word Count:           ${s.wordCount.toLocaleString()}`,
    `Character Count:      ${s.charCount.toLocaleString()}`,
    `Characters (no sp.):  ${s.charNoSpaces.toLocaleString()}`,
    `Sentence Count:       ${s.sentenceCount.toLocaleString()}`,
    `Paragraph Count:      ${s.paragraphCount.toLocaleString()}`,
    `Avg Words/Sentence:   ${s.avgWordsPerSentence}`,
    ``,
    `READING TIME ESTIMATES`,
    `${"=".repeat(40)}`,
    `Slow reader (~150 wpm):    ${Math.ceil(s.wordCount / 150)} min`,
    `Average reader (~225 wpm): ${Math.ceil(s.wordCount / 225)} min`,
    `Fast reader (~300 wpm):    ${Math.ceil(s.wordCount / 300)} min`,
  ].join("\n");
  const bytes = new TextEncoder().encode(report);
  return { bytes, name: file.name.replace(/\.docx$/i, "-stats.txt") };
}

export async function convertWordToKeywords(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: text } = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!text.trim()) throw new ToolServiceError("The document appears to be empty.");
  const freq = wordFrequency(text);
  if (freq.length === 0) throw new ToolServiceError("No significant keywords could be extracted.");
  const csv = `word,count\n${freq.map((f) => `"${f.word}",${f.count}`).join("\n")}`;
  const bytes = new TextEncoder().encode(csv);
  return { bytes, name: file.name.replace(/\.docx$/i, "-keywords.csv") };
}

export async function convertWordToSentences(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: text } = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!text.trim()) throw new ToolServiceError("The document appears to be empty.");
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 3);
  if (sentences.length === 0) throw new ToolServiceError("No sentences could be extracted.");
  const list = sentences.map((s, i) => `${i + 1}. ${s}`).join("\n");
  const bytes = new TextEncoder().encode(list);
  return { bytes, name: file.name.replace(/\.docx$/i, "-sentences.txt") };
}

export async function convertWordToParagraphs(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: text } = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!text.trim()) throw new ToolServiceError("The document appears to be empty.");
  const paragraphs = text.split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 0);
  if (paragraphs.length === 0) throw new ToolServiceError("No paragraphs could be extracted.");
  const list = paragraphs.map((p, i) => `${i + 1}. ${p}`).join("\n\n");
  const bytes = new TextEncoder().encode(list);
  return { bytes, name: file.name.replace(/\.docx$/i, "-paragraphs.txt") };
}

export async function convertWordToReadingTime(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: text } = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!text.trim()) throw new ToolServiceError("The document appears to be empty.");
  const { wordCount } = computeTextStats(text);
  const slow = Math.ceil(wordCount / 150);
  const avg = Math.ceil(wordCount / 225);
  const fast = Math.ceil(wordCount / 300);
  const report = [
    `READING TIME REPORT`,
    `${"=".repeat(40)}`,
    `File: ${file.name}`,
    `Word Count: ${wordCount.toLocaleString()} words`,
    ``,
    `Slow reader   (~150 wpm): ${slow} minute${slow !== 1 ? "s" : ""}`,
    `Average reader (~225 wpm): ${avg} minute${avg !== 1 ? "s" : ""}`,
    `Fast reader   (~300 wpm): ${fast} minute${fast !== 1 ? "s" : ""}`,
    ``,
    `Note: Estimates are based on average adult reading speeds.`,
    `Technical content may take longer than these estimates.`,
  ].join("\n");
  const bytes = new TextEncoder().encode(report);
  return { bytes, name: file.name.replace(/\.docx$/i, "-reading-time.txt") };
}

export async function convertWordToReadability(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: text } = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!text.trim()) throw new ToolServiceError("The document appears to be empty.");
  const { score, gradeLevel, label } = fleschReadability(text);
  const { wordCount, sentenceCount, avgWordsPerSentence } = computeTextStats(text);
  const report = [
    `READABILITY ANALYSIS`,
    `${"=".repeat(40)}`,
    `File: ${file.name}`,
    ``,
    `Flesch Reading Ease Score: ${score} / 100`,
    `Reading Level:             ${label}`,
    `Estimated Grade Level:     ${gradeLevel}`,
    ``,
    `DOCUMENT METRICS`,
    `${"=".repeat(40)}`,
    `Total Words:               ${wordCount.toLocaleString()}`,
    `Total Sentences:           ${sentenceCount.toLocaleString()}`,
    `Avg Words per Sentence:    ${avgWordsPerSentence}`,
    ``,
    `SCORE GUIDE`,
    `${"=".repeat(40)}`,
    `90–100  Very Easy       (5th grade)`,
    `80–90   Easy            (6th grade)`,
    `70–80   Fairly Easy     (7th grade)`,
    `60–70   Standard        (8th–9th grade)`,
    `50–60   Fairly Difficult (10th–12th grade)`,
    `30–50   Difficult       (College level)`,
    `0–30    Very Difficult  (Professional)`,
  ].join("\n");
  const bytes = new TextEncoder().encode(report);
  return { bytes, name: file.name.replace(/\.docx$/i, "-readability.txt") };
}

export async function convertWordToAsciiDoc(file: File) {
  assertDocx(file);
  const mammoth = await getMammoth();
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(await file.arrayBuffer()) });
  if (!html.trim()) throw new ToolServiceError("The document appears to be empty.");
  // Entities are decoded only once, after the final stripTags, so text like "<script>" survives.
  let adoc = html.replace(/<br\s*\/?>/gi, " +\n");
  adoc = adoc.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level: string, c: string) => `${"=".repeat(Number(level))} ${stripTags(c).trim()}\n\n`);
  adoc = adoc.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, "*$1*");
  adoc = adoc.replace(/<b(?:\s[^>]*)?>([\s\S]*?)<\/b>/gi, "*$1*");
  adoc = adoc.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, "_$1_");
  adoc = adoc.replace(/<i(?:\s[^>]*)?>([\s\S]*?)<\/i>/gi, "_$1_");
  adoc = adoc.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, "link:$1[$2]");
  adoc = adoc.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, c: string) => `* ${stripTags(c).trim()}\n`);
  adoc = adoc.replace(/<\/?[uo]l[^>]*>/gi, "\n");
  adoc = adoc.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_m, c: string) => `${stripTags(c).trim()}\n\n`);
  adoc = stripTags(adoc);
  adoc = decodeHtmlEntities(adoc);
  adoc = adoc.replace(/\n{3,}/g, "\n\n").trim();
  const bytes = new TextEncoder().encode(adoc);
  return { bytes, name: file.name.replace(/\.docx$/i, ".adoc") };
}

export async function compressPdf(file: File) {
  if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
    throw new ToolServiceError("Upload a PDF file to continue.");
  }

  const { PDFDocument } = await getPdfLib();
  const source = await PDFDocument.load(await file.arrayBuffer());
  const output = await PDFDocument.create();
  const copiedPages = await output.copyPages(source, source.getPageIndices());
  copiedPages.forEach((page) => output.addPage(page));
  output.setTitle("");
  output.setSubject("");
  output.setKeywords([]);
  output.setProducer("Toolbox Hub Server PDF Compressor");

  const bytes = await output.save({ useObjectStreams: true });
  return {
    bytes,
    name: `${file.name.replace(/\.pdf$/i, "")}-optimized.pdf`,
  };
}

export async function lookupDnsRecords(hostname: string) {
  const cleanHost = hostname.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  if (!cleanHost) {
    throw new ToolServiceError("Enter a valid hostname first.");
  }
  if (!/^(?=.{1,253}$)[a-z0-9.-]+$/i.test(cleanHost) || cleanHost.includes("..")) {
    throw new ToolServiceError("Enter a valid public hostname first.");
  }
  if (isBlockedHostname(cleanHost) || isIP(cleanHost)) {
    throw new ToolServiceError("Localhost, private IPs, and internal network targets are not allowed.", {
      status: 400,
      code: "UNSAFE_TARGET",
    });
  }

  const nodeResult = await lookupDnsRecordsWithNode(cleanHost);
  if (hasDnsRecords(nodeResult)) {
    return nodeResult;
  }

  return lookupDnsRecordsWithDoh(cleanHost);
}

async function lookupDnsRecordsWithNode(cleanHost: string) {
  const [a, aaaa, mx, ns, txt, cname, caa, srv, soa] = await Promise.allSettled([
    resolve4(cleanHost),
    resolve6(cleanHost),
    resolveMx(cleanHost),
    resolveNs(cleanHost),
    resolveTxt(cleanHost),
    resolveCname(cleanHost),
    resolveCaa(cleanHost),
    resolveSrv(cleanHost),
    resolveSoa(cleanHost),
  ]);

  const unwrap = <T,>(result: PromiseSettledResult<T>, fallback: T) =>
    result.status === "fulfilled" ? result.value : fallback;

  return {
    hostname: cleanHost,
    a: unwrap(a, [] as string[]),
    aaaa: unwrap(aaaa, [] as string[]),
    mx: unwrap(mx, [] as Awaited<ReturnType<typeof resolveMx>>),
    ns: unwrap(ns, [] as string[]),
    txt: unwrap(txt, [] as string[][]),
    cname: unwrap(cname, [] as string[]),
    caa: unwrap(caa, [] as Awaited<ReturnType<typeof resolveCaa>>),
    srv: unwrap(srv, [] as Awaited<ReturnType<typeof resolveSrv>>),
    soa: soa.status === "fulfilled" ? soa.value : null,
  };
}

type DohAnswer = {
  data?: string;
};

type DohResponse = {
  Answer?: DohAnswer[];
};

async function resolveDnsOverHttps(cleanHost: string, type: string) {
  const query = new URLSearchParams({
    name: cleanHost,
    type,
    cd: "false",
    do: "false",
  });

  const response = await fetchWithTimeout(`https://dns.google/resolve?${query.toString()}`, {
    headers: {
      Accept: "application/dns-json",
    },
    cache: "no-store",
    timeoutMs: 12_000,
  });

  if (!response.ok) {
    throw new ToolServiceError("The DNS resolver is temporarily unavailable.", {
      status: 502,
      code: "UPSTREAM_UNAVAILABLE",
    });
  }

  return (await response.json()) as DohResponse;
}

function parseMxRecord(value: string) {
  const match = value.trim().match(/^(\d+)\s+(.+)$/);
  if (!match) {
    return { exchange: value.trim(), priority: 0 };
  }

  return {
    priority: Number(match[1]),
    exchange: match[2].replace(/\.$/, ""),
  };
}

function parseSrvRecord(value: string) {
  const match = value.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/);
  if (!match) {
    return { priority: 0, weight: 0, port: 0, name: value.trim() };
  }

  return {
    priority: Number(match[1]),
    weight: Number(match[2]),
    port: Number(match[3]),
    name: match[4].replace(/\.$/, ""),
  };
}

function parseCaaRecord(value: string) {
  const match = value.trim().match(/^(\d+)\s+([A-Za-z0-9-]+)\s+"?(.*?)"?$/);
  if (!match) {
    return { critical: 0, issue: "", value: value.trim() };
  }

  return {
    critical: Number(match[1]),
    issue: match[2],
    value: match[3],
  };
}

function parseSoaRecord(value: string) {
  const match = value.trim().match(/^(\S+)\s+(\S+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/);
  if (!match) {
    return null;
  }

  return {
    nsname: match[1].replace(/\.$/, ""),
    hostmaster: match[2].replace(/\.$/, ""),
    serial: Number(match[3]),
    refresh: Number(match[4]),
    retry: Number(match[5]),
    expire: Number(match[6]),
    minttl: Number(match[7]),
  };
}

async function lookupDnsRecordsWithDoh(cleanHost: string) {
  const [a, aaaa, mx, ns, txt, cname, caa, srv, soa] = await Promise.all([
    resolveDnsOverHttps(cleanHost, "A"),
    resolveDnsOverHttps(cleanHost, "AAAA"),
    resolveDnsOverHttps(cleanHost, "MX"),
    resolveDnsOverHttps(cleanHost, "NS"),
    resolveDnsOverHttps(cleanHost, "TXT"),
    resolveDnsOverHttps(cleanHost, "CNAME"),
    resolveDnsOverHttps(cleanHost, "CAA"),
    resolveDnsOverHttps(cleanHost, "SRV"),
    resolveDnsOverHttps(cleanHost, "SOA"),
  ]);

  const readAnswers = (response: DohResponse) =>
    response.Answer?.map((answer) => answer.data).filter((value): value is string => Boolean(value)) ?? [];

  return {
    hostname: cleanHost,
    a: readAnswers(a),
    aaaa: readAnswers(aaaa),
    mx: readAnswers(mx).map(parseMxRecord),
    ns: readAnswers(ns).map((value) => value.replace(/\.$/, "")),
    txt: readAnswers(txt).map((value) => [value.replace(/^"|"$/g, "")]),
    cname: readAnswers(cname).map((value) => value.replace(/\.$/, "")),
    caa: readAnswers(caa).map(parseCaaRecord),
    srv: readAnswers(srv).map(parseSrvRecord),
    soa: parseSoaRecord(readAnswers(soa)[0] ?? ""),
  };
}

function hasDnsRecords(result: {
  a: string[];
  aaaa: string[];
  mx: Awaited<ReturnType<typeof resolveMx>>;
  ns: string[];
  txt: string[][];
  cname: string[];
  caa: Awaited<ReturnType<typeof resolveCaa>>;
  srv: Awaited<ReturnType<typeof resolveSrv>>;
  soa: Awaited<ReturnType<typeof resolveSoa>> | null;
}) {
  return Boolean(
    result.a.length ||
    result.aaaa.length ||
    result.mx.length ||
    result.ns.length ||
    result.txt.length ||
    result.cname.length ||
    result.caa.length ||
    result.srv.length ||
    result.soa,
  );
}

export async function fetchPageSpeedReport(
  url: string,
  options?: { unavailableMessage?: string },
) {
  const normalizedUrl = await normalizePublicHttpUrl(url);
  const apiKey = requireEnvVar(
    "PAGESPEED_API_KEY",
    options?.unavailableMessage ?? "Website speed testing is not enabled on this deployment yet.",
  );
  const query = new URLSearchParams();
  query.set("url", normalizedUrl.toString());
  query.set("strategy", "mobile");
  ["performance", "accessibility", "best-practices", "seo"].forEach((category) => query.append("category", category));
  query.set("key", apiKey);

  const response = await fetchWithTimeout(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${query.toString()}`, {
    next: { revalidate: 1800 },
    timeoutMs: 20_000,
  });

  if (!response.ok) {
    throw new ToolServiceError(
      "The website speed service could not return a report for that URL right now.",
      { status: response.status === 429 ? 503 : 502, code: "UPSTREAM_UNAVAILABLE" },
    );
  }

  return (await response.json()) as Record<string, unknown>;
}

export function summarizePageSpeedReport(report: Record<string, unknown>) {
  const lighthouse = (report.lighthouseResult ?? {}) as Record<string, unknown>;
  const categories = (lighthouse.categories ?? {}) as Record<string, { score?: number }>;
  const audits = (lighthouse.audits ?? {}) as Record<string, { title?: string; displayValue?: string; score?: number; description?: string }>;

  return {
    finalUrl: String(report.id ?? ""),
    performanceScore: Math.round((categories.performance?.score ?? 0) * 100),
    accessibilityScore: Math.round((categories.accessibility?.score ?? 0) * 100),
    bestPracticesScore: Math.round((categories["best-practices"]?.score ?? 0) * 100),
    seoScore: Math.round((categories.seo?.score ?? 0) * 100),
    metrics: {
      firstContentfulPaint: audits["first-contentful-paint"]?.displayValue ?? "Unavailable",
      largestContentfulPaint: audits["largest-contentful-paint"]?.displayValue ?? "Unavailable",
      totalBlockingTime: audits["total-blocking-time"]?.displayValue ?? "Unavailable",
      cumulativeLayoutShift: audits["cumulative-layout-shift"]?.displayValue ?? "Unavailable",
      speedIndex: audits["speed-index"]?.displayValue ?? "Unavailable",
      interactive: audits.interactive?.displayValue ?? "Unavailable",
    },
    notes: [
      audits["uses-responsive-images"]?.title,
      audits.viewport?.title,
      audits["font-size"]?.title,
      audits["tap-targets"]?.title,
    ].filter(Boolean),
    rawAudits: audits,
  };
}

export async function fetchScreenshot(url: string) {
  const normalizedUrl = await normalizePublicHttpUrl(url);
  const serviceUrl = requireEnvVar(
    "SCREENSHOT_SERVICE_URL",
    "Website screenshots are not enabled on this deployment yet.",
  );
  const screenshotUrl = new URL(serviceUrl);
  screenshotUrl.searchParams.set("url", normalizedUrl.toString());
  const response = await fetchWithTimeout(screenshotUrl, {
    redirect: "manual",
    next: { revalidate: 3600 },
    headers: (() => {
      const headerName = process.env.SCREENSHOT_SERVICE_AUTH_HEADER?.trim();
      const headerValue = process.env.SCREENSHOT_SERVICE_API_KEY?.trim();
      return headerName && headerValue ? { [headerName]: headerValue } : {};
    })(),
    timeoutMs: 20_000,
  });

  if (!response.ok) {
    throw new ToolServiceError("The website screenshot service could not capture that page right now.", {
      status: 502,
      code: "UPSTREAM_UNAVAILABLE",
    });
  }

  try {
    const image = await readScreenshotResponse(response);
    const extension = image.contentType === "image/jpeg" ? "jpg" : image.contentType === "image/webp" ? "webp" : "png";
    return {
      ...image,
      name: `${normalizedUrl.hostname.replace(/[^a-z0-9.-]+/gi, "-")}-screenshot.${extension}`,
    };
  } catch {
    throw new ToolServiceError("The screenshot service returned an invalid or oversized image.", {
      status: 502,
      code: "INVALID_UPSTREAM_RESPONSE",
    });
  }
}

export async function analyzeMobileFriendliness(url: string) {
  return buildMobileReport(url, async (targetUrl) => {
    const pageSpeed = await fetchPageSpeedReport(targetUrl, {
      unavailableMessage: "Mobile-friendly checking is not enabled on this deployment yet.",
    });
    return summarizePageSpeedReport(pageSpeed);
  });
}

export async function removeImageBackground(file: File) {
  const apiKey = requireEnvVar(
    "REMOVE_BG_API_KEY",
    "Background removal is not enabled on this deployment yet.",
  );

  const formData = new FormData();
  formData.append("image_file", file);
  formData.append("size", "auto");
  formData.append("format", "png");

  const response = await fetchWithTimeout("https://api.remove.bg/v1.0/removebg", {
    method: "POST",
    headers: {
      "X-Api-Key": apiKey,
    },
    body: formData,
    timeoutMs: 20_000,
  });

  if (!response.ok) {
    throw new ToolServiceError("The background-removal service could not process that image right now.", {
      status: 502,
      code: "UPSTREAM_UNAVAILABLE",
    });
  }

  return {
    contentType: response.headers.get("content-type") || "image/png",
    bytes: new Uint8Array(await response.arrayBuffer()),
    name: `${file.name.replace(/\.[^.]+$/, "")}-no-background.png`,
  };
}

export async function runPdfOcr(file: File) {
  const apiKey = requireEnvVar(
    "OCR_SPACE_API_KEY",
    "PDF OCR is not enabled on this deployment yet.",
  );

  const formData = new FormData();
  formData.append("file", file);
  formData.append("isOverlayRequired", "false");
  formData.append("OCREngine", "2");
  formData.append("scale", "true");
  formData.append("language", "eng");
  formData.append("filetype", "PDF");

  const response = await fetchWithTimeout("https://api.ocr.space/parse/image", {
    method: "POST",
    headers: {
      apikey: apiKey,
    },
    body: formData,
    timeoutMs: 25_000,
  });

  if (!response.ok) {
    throw new ToolServiceError("The OCR service could not process that PDF right now.", {
      status: 502,
      code: "UPSTREAM_UNAVAILABLE",
    });
  }

  const data = (await response.json()) as {
    IsErroredOnProcessing?: boolean;
    ErrorMessage?: string[] | string;
    ParsedResults?: Array<{ ParsedText?: string }>;
  };

  if (data.IsErroredOnProcessing) {
    const message = Array.isArray(data.ErrorMessage) ? data.ErrorMessage.join(" ") : data.ErrorMessage;
    throw new ToolServiceError(message || "OCR processing failed for this PDF.");
  }

  const text = (data.ParsedResults ?? [])
    .map((result) => result.ParsedText?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n")
    .trim();

  if (!text) {
    throw new ToolServiceError("OCR completed, but no readable text was returned.");
  }

  return text;
}
