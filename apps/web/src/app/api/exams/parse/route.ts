import crypto from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getUploadsDir } from "@/lib/db/sqlite";
import { getParserBaseUrl } from "@/lib/exam/exams";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để tạo đề." }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Vui lòng chọn file .docx, .pdf hoặc .xlsx." }, { status: 400 });
    }

    const uploadToken = crypto.randomBytes(8).toString("hex");
    const mediaOutDir = path.join(getUploadsDir(), uploadToken, "media");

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
    return NextResponse.json({ upload_token: uploadToken, result });
  } catch (err) {
    console.error("parse proxy error:", err);
    return NextResponse.json(
      { error: "Không kết nối được Python Parser Service (mặc định http://127.0.0.1:8001). Hãy kiểm tra đã bật service chưa." },
      { status: 502 }
    );
  }
}
