"use client";

import { useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { buttonClass, Field, formatFileSize, Notice, ToolShell } from "@/components/tools/common";

function getFilename(response: Response, fallbackName: string) {
  const disposition = response.headers.get("content-disposition") ?? "";
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1]);
    } catch {
      // Fall through to the ASCII filename.
    }
  }
  const match = /filename="([^"]+)"/i.exec(disposition);
  return match?.[1] ?? fallbackName;
}

function getFallbackFilename(tool: ToolDefinition, file: File) {
  const baseName = file.name.replace(/\.docx$/i, "");
  const extensionMap: Record<string, string> = {
    "word-to-html": "html",
    "word-to-email-html": "html",
    "word-to-plain-html": "html",
    "word-to-markdown": "md",
    "word-to-asciidoc": "adoc",
    "word-to-json": "json",
    "word-to-csv": "csv",
    "word-to-pdf": "pdf",
  };
  const extension = extensionMap[tool.slug] ?? "txt";
  return `${baseName}-${tool.slug}.${extension}`;
}

export function WordDocumentTool({ tool }: { tool: ToolDefinition }) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function runConversion() {
    if (!file) {
      setError("Choose a .docx Word document first.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`/api/tools/${tool.slug}`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(data?.error ?? "Unable to process that Word document.");
      }

      const blob = await response.blob();
      const filename = getFilename(response, getFallbackFilename(tool, file));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setSuccess(`Created ${filename}.`);
    } catch (conversionError) {
      setError(conversionError instanceof Error ? conversionError.message : "Unable to process that Word document.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ToolShell title={tool.name} description={tool.shortDescription}>
      <Field label="Word document" hint="Upload a .docx file up to 15 MB.">
        <input
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setError("");
            setSuccess("");
          }}
          className="w-full rounded-[1.35rem] border border-dashed border-[color:var(--border)] bg-white/90 px-4 py-4 text-sm text-[color:var(--foreground)] file:mr-4 file:rounded-full file:border-0 file:bg-[color:var(--soft)] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-[color:var(--primary-dark)] dark:bg-slate-800"
        />
      </Field>

      {file ? (
        <div className="rounded-[1.35rem] border border-[color:var(--border)] bg-[color:var(--surface-alt)] px-4 py-3 text-sm text-[color:var(--muted)]">
          <span className="font-semibold text-[color:var(--foreground)]">{file.name}</span>
          <span className="ml-2">({formatFileSize(file.size)})</span>
        </div>
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}
      {success ? <Notice tone="success">{success}</Notice> : null}

      <button type="button" onClick={runConversion} disabled={loading || !file} className={buttonClass}>
        {loading ? "Processing..." : `Run ${tool.name}`}
      </button>
    </ToolShell>
  );
}
