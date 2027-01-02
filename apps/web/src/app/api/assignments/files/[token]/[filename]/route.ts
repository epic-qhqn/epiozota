import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUploadsDir } from "@/lib/db/sqlite";

const MIME_MAP: Record<string, { mime: string; inline: boolean }> = {
  ".png": { mime: "image/png", inline: true },
  ".jpg": { mime: "image/jpeg", inline: true },
  ".jpeg": { mime: "image/jpeg", inline: true },
  ".webp": { mime: "image/webp", inline: true },
  ".gif": { mime: "image/gif", inline: true },
  ".pdf": { mime: "application/pdf", inline: true },
  ".mp3": { mime: "audio/mpeg", inline: true },
  ".mp4": { mime: "video/mp4", inline: true },
  ".txt": { mime: "text/plain; charset=utf-8", inline: true },
  ".doc": { mime: "application/msword", inline: false },
  ".docx": {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    inline: false,
  },
  ".xls": { mime: "application/vnd.ms-excel", inline: false },
  ".xlsx": {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    inline: false,
  },
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string; filename: string }> }
) {
  const { token, filename } = await context.params;
  const decodedName = decodeURIComponent(filename);

  if (!/^[a-f0-9-]{8,64}$/i.test(token)) {
    return NextResponse.json({ error: "Token không hợp lệ." }, { status: 400 });
  }
  if (
    !decodedName ||
    decodedName !== path.basename(decodedName) ||
    decodedName.includes("..") ||
    decodedName.includes("/") ||
    decodedName.includes("\\")
  ) {
    return NextResponse.json({ error: "Tên tệp không hợp lệ." }, { status: 400 });
  }

  const assignmentsRoot = path.resolve(getUploadsDir(), "assignments");
  const resolvedFile = path.resolve(assignmentsRoot, token, decodedName);
  if (!resolvedFile.startsWith(assignmentsRoot + path.sep) || !fs.existsSync(resolvedFile)) {
    return NextResponse.json({ error: "Không tìm thấy tệp." }, { status: 404 });
  }

  const ext = path.extname(decodedName).toLowerCase();
  const info = MIME_MAP[ext] || { mime: "application/octet-stream", inline: false };
  const data = fs.readFileSync(resolvedFile);

  return new NextResponse(data, {
    status: 200,
    headers: {
      "Content-Type": info.mime,
      "Content-Disposition": `${info.inline ? "inline" : "attachment"}; filename="${decodedName.replace(/"/g, "")}"`,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
