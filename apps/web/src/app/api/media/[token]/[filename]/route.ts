import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUploadsDir } from "@/lib/db/sqlite";

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wmf": "image/x-wmf",
  ".emf": "image/x-emf",
  ".pdf": "application/pdf",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string; filename: string }> }
) {
  const { token, filename } = await context.params;
  if (!/^[a-zA-Z0-9_-]+$/.test(token) || !/^[a-zA-Z0-9_.-]+$/.test(filename)) {
    return new NextResponse("Invalid path", { status: 400 });
  }

  const filePath = path.join(getUploadsDir(), token, "media", filename);
  const resolvedRoot = path.resolve(getUploadsDir());
  const resolvedFile = path.resolve(filePath);
  if (!resolvedFile.startsWith(resolvedRoot + path.sep) || !fs.existsSync(resolvedFile)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const ext = path.extname(filename).toLowerCase();
  const data = fs.readFileSync(resolvedFile);
  const headers: Record<string, string> = {
    "Content-Type": MIME_MAP[ext] || "application/octet-stream",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (ext === ".svg") {
    headers["Content-Security-Policy"] = "sandbox";
  }
  if (ext === ".pdf") {
    headers["Content-Disposition"] = `inline; filename="${filename}"`;
  }
  return new NextResponse(data, { headers });
}
