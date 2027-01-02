import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb, getUploadsDir } from "@/lib/db/sqlite";
import { loadExamByIdOrCode } from "@/lib/exam/exams";

const ALLOWED_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const exam = loadExamByIdOrCode(id, true);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  if (exam.owner_id !== user.id) return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Vui lòng chọn ảnh." }, { status: 400 });
  }
  if (file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "Ảnh tối đa 8MB." }, { status: 400 });
  }

  const ext = (path.extname(file.name) || ".png").toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    return NextResponse.json({ error: "Chỉ hỗ trợ ảnh PNG, JPG, WEBP, GIF." }, { status: 400 });
  }

  const token = `exam_${exam.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16)}`;
  const mediaDir = path.join(getUploadsDir(), token, "media");
  fs.mkdirSync(mediaDir, { recursive: true });

  const imageId = `img_u_${crypto.randomBytes(3).toString("hex")}`;
  const filename = `${imageId}${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());
  fs.writeFileSync(path.join(mediaDir, filename), buf);

  const url = `/api/media/${token}/${filename}`;
  const manifest = { ...(exam.media_manifest || {}), [imageId]: url };
  const db = getDb();
  db.prepare("UPDATE exams SET media_manifest_json = ?, updated_at = ? WHERE id = ?").run(
    JSON.stringify(manifest),
    new Date().toISOString(),
    exam.id
  );

  return NextResponse.json({
    image_id: imageId,
    url,
    token: `[img:$${imageId}$]`,
    media_manifest: manifest,
  });
}
