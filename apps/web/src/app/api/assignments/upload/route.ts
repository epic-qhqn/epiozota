import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUploadsDir } from "@/lib/db/sqlite";

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".mp3",
  ".mp4",
  ".txt",
]);

function sanitizeFilename(name: string): string {
  const base = path.basename(name || "file");
  const ext = path.extname(base).toLowerCase();
  const stem = base
    .slice(0, base.length - ext.length)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return `${stem || "tep"}${ext}`;
}

export async function POST(req: Request) {
  try {
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Không tìm thấy tệp tải lên." }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "Tệp rỗng." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Tệp vượt quá giới hạn 15MB." }, { status: 400 });
    }

    const ext = path.extname(file.name || "").toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return NextResponse.json(
        { error: `Định dạng tệp "${ext || "không rõ"}" không được hỗ trợ.` },
        { status: 400 }
      );
    }

    const token = crypto.randomUUID();
    const safeName = sanitizeFilename(file.name);
    const outDir = path.join(getUploadsDir(), "assignments", token);
    fs.mkdirSync(outDir, { recursive: true });

    const buf = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(path.join(outDir, safeName), buf);

    return NextResponse.json({
      attachment: {
        id: crypto.randomUUID(),
        name: file.name,
        url: `/api/assignments/files/${token}/${encodeURIComponent(safeName)}`,
        mime_type: file.type || "application/octet-stream",
        size: file.size,
      },
    });
  } catch (err) {
    console.error("assignment upload error:", err);
    return NextResponse.json({ error: "Không thể tải tệp lên." }, { status: 500 });
  }
}
