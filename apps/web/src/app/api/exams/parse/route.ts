import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getUploadsDir } from "@/lib/db/sqlite";
import { getParserBaseUrl } from "@/lib/exam/exams";
import { checkRateLimit } from "@/lib/security/rateLimit";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để tạo đề." }, { status: 401 });
  }
  const rl = checkRateLimit(`parse:${user.id}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Bạn phân tích file quá nhanh. Vui lòng chờ ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Vui lòng chọn file .docx, .pdf hoặc .xlsx." }, { status: 400 });
    }

    const uploadToken = crypto.randomBytes(8).toString("hex");
    const mediaOutDir = path.join(getUploadsDir(), uploadToken, "media");
    const ext = path.extname(file.name).toLowerCase();
    const isPdf = ext === ".pdf" || file.type === "application/pdf";
    let sourceFileUrl: string | null = null;

    if (isPdf) {
      fs.mkdirSync(mediaOutDir, { recursive: true });
      const rawBuf = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(path.join(mediaOutDir, "source.pdf"), rawBuf);
      sourceFileUrl = `/api/media/${uploadToken}/source.pdf`;
    }

    const forward = new FormData();
    forward.append("file", file, file.name);
    forward.append("media_out_dir", mediaOutDir);
    forward.append("media_url_prefix", `/api/media/${uploadToken}`);

    const parserRes = await fetch(`${getParserBaseUrl()}/parse`, {
      method: "POST",
      body: forward,
    });

    if (!parserRes.ok) {
      const errData = await parserRes.json().catch(() => ({ detail: "Parser service lỗi." }));
      return NextResponse.json(
        { error: errData.detail || "Không thể xử lý file đề." },
        { status: parserRes.status }
      );
    }

    const result = await parserRes.json();
    return NextResponse.json({
      upload_token: uploadToken,
      source_file_url: sourceFileUrl,
      result,
    });
  } catch (err) {
    console.error("parse proxy error:", err);
    return NextResponse.json(
      { error: "Không kết nối được Python Parser Service (mặc định http://127.0.0.1:8001). Hãy kiểm tra đã bật service chưa." },
      { status: 502 }
    );
  }
}
