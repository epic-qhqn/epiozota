import type fs from "node:fs";

export const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
export const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg", ".opus", ".webm"]);

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 30 * 1024 * 1024;

export const MEDIA_MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wmf": "image/x-wmf",
  ".emf": "image/x-emf",
  ".pdf": "application/pdf",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
  ".webm": "audio/webm",
};

export type ParsedByteRange =
  | { invalid: true }
  | { invalid: false; start: number; end: number; chunkSize: number };

export function parseHttpByteRange(
  rangeHeader: string | null,
  fileSize: number
): ParsedByteRange | null {
  if (!rangeHeader) return null;
  if (!Number.isFinite(fileSize) || fileSize <= 0) return { invalid: true };

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return { invalid: true };

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return { invalid: true };

  let start: number;
  let end: number;

  if (!rawStart && rawEnd) {
    // Suffix byte range: bytes=-500
    const suffixLen = Number(rawEnd);
    if (!Number.isInteger(suffixLen) || suffixLen <= 0) return { invalid: true };
    start = Math.max(0, fileSize - suffixLen);
    end = fileSize - 1;
  } else {
    start = Number(rawStart);
    if (!Number.isInteger(start) || start < 0 || start >= fileSize) return { invalid: true };
    if (rawEnd) {
      end = Number(rawEnd);
      if (!Number.isInteger(end) || end < start) return { invalid: true };
      end = Math.min(end, fileSize - 1);
    } else {
      end = fileSize - 1;
    }
  }

  if (start > end) return { invalid: true };
  return { invalid: false, start, end, chunkSize: end - start + 1 };
}

export function buildMediaEtag(size: number, mtimeMs: number): string {
  return `"${size}-${Math.floor(mtimeMs)}"`;
}

export function nodeReadStreamToWeb(stream: fs.ReadStream): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      stream.on("data", (chunk: string | Buffer) => {
        try {
          if (typeof chunk === "string") {
            controller.enqueue(Buffer.from(chunk));
          } else {
            controller.enqueue(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
          }
        } catch {
          stream.destroy();
        }
      });
      stream.on("end", () => {
        try {
          controller.close();
        } catch {}
      });
      stream.on("error", (err) => {
        try {
          controller.error(err);
        } catch {}
      });
    },
    cancel() {
      stream.destroy();
    },
  });
}
