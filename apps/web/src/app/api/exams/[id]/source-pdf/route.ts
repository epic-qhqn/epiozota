import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb, getUploadsDir } from "@/lib/db/sqlite";
import { loadExamByIdOrCode } from "@/lib/exam/exams";

const MAX_PDF_BYTES = 25 * 1024 * 1024;

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const exam = loadExamByIdOrCode(id, true);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  if (exam.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền sửa đề này." }, { status: 403 });
  }

  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Vui lòng chọn file PDF." }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "File PDF rỗng." }, { status: 400 });
  }
  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json({ error: "File PDF tối đa 25MB." }, { status: 400 });
  }

  const ext = path.extname(file.name).toLowerCase();
  if (ext !== ".pdf") {
    return NextResponse.json({ error: "Chỉ hỗ trợ tệp định dạng .pdf." }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return NextResponse.json({ error: "Tệp tải lên không phải PDF hợp lệ." }, { status: 400 });
  }

  const token = `exam_${exam.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16)}`;
  const mediaDir = path.join(getUploadsDir(), token, "media");
  fs.mkdirSync(mediaDir, { recursive: true });

  const filename = `source_${crypto.randomBytes(3).toString("hex")}.pdf`;
  fs.writeFileSync(path.join(mediaDir, filename), buf);

  const url = `/api/media/${token}/${filename}`;
  const nextSourceName = exam.source_filename && exam.source_filename.trim()
    ? exam.source_filename
    : file.name;

  getDb()
    .prepare("UPDATE exams SET source_file_url = ?, source_filename = ?, updated_at = ? WHERE id = ?")
    .run(url, nextSourceName, new Date().toISOString(), exam.id);

  return NextResponse.json({
    source_file_url: url,
    source_filename: nextSourceName,
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const exam = loadExamByIdOrCode(id, true);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  if (exam.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền sửa đề này." }, { status: 403 });
  }

  getDb()
    .prepare("UPDATE exams SET source_file_url = NULL, updated_at = ? WHERE id = ?")
    .run(new Date().toISOString(), exam.id);

  return NextResponse.json({ ok: true });
}
