import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb, getUploadsDir } from "@/lib/db/sqlite";
import { loadExamByIdOrCode } from "@/lib/exam/exams";
import {
  AUDIO_EXTS,
  IMAGE_EXTS,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
} from "@/lib/media/rangeStream";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền tải file lên đề thi." }, { status: 403 });
  }

  const exam = loadExamByIdOrCode(id, true);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  if (exam.owner_id !== user.id) return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Vui lòng chọn tệp ảnh hoặc âm thanh." }, { status: 400 });
  }

  const ext = (path.extname(file.name) || "").toLowerCase() || ".png";
  const isImage = IMAGE_EXTS.has(ext);
  const isAudio = AUDIO_EXTS.has(ext);
  if (!isImage && !isAudio) {
    return NextResponse.json(
      { error: "Chỉ hỗ trợ ảnh (PNG, JPG, WEBP, GIF) hoặc audio (MP3, WAV, M4A, AAC, OGG, OPUS, WEBM)." },
      { status: 400 }
    );
  }

  const maxBytes = isAudio ? MAX_AUDIO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: isAudio ? "File âm thanh tối đa 30MB." : "Ảnh tối đa 8MB." },
      { status: 400 }
    );
  }

  const token = `exam_${exam.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16)}`;
  const mediaDir = path.join(getUploadsDir(), token, "media");
  fs.mkdirSync(mediaDir, { recursive: true });

  const buf = Buffer.from(await file.arrayBuffer());
  const contentHash = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12);
  const mediaId = `${isAudio ? "aud_u_" : "img_u_"}${contentHash}`;
  const filename = `${mediaId}${ext}`;
  const targetPath = path.join(mediaDir, filename);

  // Content-addressed deduplication saves disk space & bandwidth
  const deduplicated = fs.existsSync(targetPath);
  if (!deduplicated) {
    fs.writeFileSync(targetPath, buf);
  }

  const url = `/api/media/${token}/${filename}`;
  const manifest = { ...(exam.media_manifest || {}), [mediaId]: url };
  const db = getDb();
  db.prepare("UPDATE exams SET media_manifest_json = ?, updated_at = ? WHERE id = ?").run(
    JSON.stringify(manifest),
    new Date().toISOString(),
    exam.id
  );

  let dslToken = `[img:$${mediaId}$]`;
  if (isAudio) {
    const rawMax = fd.get("max_plays");
    if (rawMax === "default") {
      dslToken = `[audio:$${mediaId}$]`;
    } else {
      const parsed = rawMax !== null ? Number(String(rawMax)) : 2;
      const clamped = Number.isFinite(parsed) ? Math.max(0, Math.min(20, Math.round(parsed))) : 2;
      dslToken = `[audio:$${mediaId}$|max=${clamped}]`;
    }
  }

  return NextResponse.json({
    image_id: mediaId,
    media_id: mediaId,
    kind: isAudio ? "audio" : "image",
    url,
    token: dslToken,
    deduplicated,
    media_manifest: manifest,
  });
}
