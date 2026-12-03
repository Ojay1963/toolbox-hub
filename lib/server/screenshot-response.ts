export const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;

const imageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

function matchesImageSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "image/png") {
    return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  }
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/webp") {
    return bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
  }
  return false;
}

export async function readScreenshotResponse(response: Response): Promise<{ contentType: string; bytes: Uint8Array }> {
  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!imageTypes.has(contentType)) throw new Error("Unsupported screenshot image type.");
  const length = response.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_SCREENSHOT_BYTES)) {
    throw new Error("Screenshot response is too large or has an invalid size.");
  }
  if (!response.body) throw new Error("Screenshot response is empty.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; void reader.cancel().catch(() => undefined); }, 15_000);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (timedOut) throw new Error("Screenshot response timed out.");
      if (done) break;
      total += value.byteLength;
      if (total > MAX_SCREENSHOT_BYTES) throw new Error("Screenshot response is too large.");
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  if (!matchesImageSignature(contentType, bytes)) throw new Error("Screenshot data does not match its image type.");
  return { contentType, bytes };
}
