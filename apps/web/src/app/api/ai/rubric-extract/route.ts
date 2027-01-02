import { NextResponse } from "next/server";
import { AiServiceError, callUserGeminiJson } from "@/lib/ai/geminiClient";
import { normalizeCriteria } from "@/lib/ai/rubricTypes";
import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rateLimit";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Chỉ giáo viên được sử dụng tính năng này." }, { status: 403 });
  }

  const rl = checkRateLimit(`ai:${user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Bạn thao tác AI quá nhanh. Vui lòng thử lại sau ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    raw_text?: string;
    max_points?: number;
    question_stem?: string;
    subject?: string;
  };
  const rawText = String(body.raw_text || "").trim();
  if (!rawText) {
    return NextResponse.json({ error: "Vui lòng dán hướng dẫn chấm / đáp án mẫu." }, { status: 400 });
  }
  const maxPoints = Number.isFinite(Number(body.max_points)) && Number(body.max_points) > 0
    ? Number(body.max_points)
    : 10;

  const systemPrompt =
    "Bạn là trợ lý giáo viên Việt Nam. Hãy tách hướng dẫn chấm/đáp án mẫu thành ma trận ba-rem tiêu chí ngắn gọn để giáo viên duyệt. Chỉ trả về JSON hợp lệ theo cấu trúc: {\"criteria\":[{\"id\":\"c_1\",\"label\":\"...\",\"description\":\"...\",\"points\":0.5,\"keywords\":[\"...\"]}]}. Tổng điểm points phải bằng max_points. Không thêm markdown.";

  const userPrompt = [
    body.subject ? `Môn học: ${body.subject}` : "",
    body.question_stem ? `Đề bài: ${body.question_stem.slice(0, 1200)}` : "",
    `Tổng điểm tối đa: ${maxPoints}`,
    `Hướng dẫn chấm / Đáp án mẫu:\n${rawText.slice(0, 6000)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const result = await callUserGeminiJson<{ criteria?: unknown }>({
      userId: user.id,
      kind: "rubric_extract",
      systemPrompt,
      userPrompt,
    });
    const criteria = normalizeCriteria(result.data?.criteria, maxPoints);
    if (criteria.length === 0) {
      return NextResponse.json(
        { error: "AI chưa tách được tiêu chí rõ ràng. Vui lòng thử dán chi tiết hơn." },
        { status: 502 }
      );
    }
    return NextResponse.json({
      criteria,
      model: result.model,
      cached: result.cached,
      total_tokens: result.total_tokens,
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error("rubric-extract error:", err);
    return NextResponse.json({ error: "Không tách được ba-rem bằng AI." }, { status: 500 });
  }
}
