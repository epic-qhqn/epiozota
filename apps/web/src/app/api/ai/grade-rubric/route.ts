import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  AiServiceError,
  callUserGeminiJson,
  type GeminiInlineImage,
} from "@/lib/ai/geminiClient";
import {
  getGradingDraft,
  getRubric,
  updateGradingDraftStatus,
  upsertGradingDraft,
} from "@/lib/ai/rubricService";
import {
  reconcileAiItemsWithRubric,
  type DraftTargetType,
} from "@/lib/ai/rubricTypes";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb, getUploadsDir } from "@/lib/db/sqlite";
import { checkRateLimit } from "@/lib/security/rateLimit";
import type { AssignmentAttachment } from "@/lib/types";

function isValidDraftTargetType(v: string): v is DraftTargetType {
  return v === "exam_attempt_question" || v === "assignment_submission";
}

function readAssignmentImagesForVision(attachments: AssignmentAttachment[]): GeminiInlineImage[] {
  const assignmentsRoot = path.resolve(getUploadsDir(), "assignments");
  const out: GeminiInlineImage[] = [];

  for (const att of attachments) {
    if (out.length >= 4) break;
    const isImg =
      String(att.mime_type || "").startsWith("image/") ||
      /\.(png|jpe?g|webp|gif)$/i.test(att.name || "");
    if (!isImg) continue;

    // Expected URL: /api/assignments/files/<token>/<filename>
    const m = /^\/api\/assignments\/files\/([a-f0-9-]{8,64})\/([^/?#]+)$/i.exec(att.url || "");
    if (!m) continue;
    const token = m[1];
    const filename = decodeURIComponent(m[2]);
    if (!filename || filename !== path.basename(filename) || filename.includes("..")) continue;

    const resolved = path.resolve(assignmentsRoot, token, filename);
    if (!resolved.startsWith(assignmentsRoot + path.sep) || !fs.existsSync(resolved)) continue;
    try {
      const stat = fs.statSync(resolved);
      if (!stat.isFile() || stat.size > 4 * 1024 * 1024) continue;
      const buf = fs.readFileSync(resolved);
      const ext = path.extname(filename).toLowerCase();
      const mimeType =
        ext === ".png"
          ? "image/png"
          : ext === ".webp"
          ? "image/webp"
          : ext === ".gif"
          ? "image/gif"
          : "image/jpeg";
      out.push({ mimeType, base64Data: buf.toString("base64") });
    } catch {
      // Skip unreadable file
    }
  }
  return out;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền." }, { status: 403 });
  }

  const url = new URL(req.url);
  const targetType = url.searchParams.get("target_type") || "";
  const targetId = (url.searchParams.get("target_id") || "").trim();
  if (!isValidDraftTargetType(targetType) || !targetId) {
    return NextResponse.json({ error: "Tham số không hợp lệ." }, { status: 400 });
  }

  const draft = getGradingDraft(user.id, targetType, targetId);
  return NextResponse.json({ draft });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    target_type?: string;
    target_id?: string;
    status?: string;
  };
  const targetType = String(body.target_type || "");
  const targetId = String(body.target_id || "").trim();
  const status = body.status === "accepted" || body.status === "dismissed" ? body.status : "pending";
  if (!isValidDraftTargetType(targetType) || !targetId) {
    return NextResponse.json({ error: "Tham số không hợp lệ." }, { status: 400 });
  }

  const updated = updateGradingDraftStatus(user.id, targetType, targetId, status);
  return NextResponse.json({ draft: updated });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Chỉ giáo viên được sử dụng AI chấm gợi ý." }, { status: 403 });
  }

  const rl = checkRateLimit(`ai:${user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Bạn thao tác AI quá nhanh. Vui lòng thử lại sau ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    target_type?: string;
    attempt_id?: string;
    question_id?: string;
    assignment_id?: string;
    submission_id?: string;
    force?: boolean;
  };

  const targetType = String(body.target_type || "");
  const db = getDb();

  const systemPrompt =
    "Bạn là trợ lý hỗ trợ giáo viên Việt Nam rà soát bài làm tự luận theo ma trận ba-rem. Bạn KHÔNG chốt điểm cuối cùng thay giáo viên mà chỉ đánh dấu từng tiêu chí: \"met\" (đủ ý), \"partial\" (mới đạt 1 phần), hoặc \"missing\" (chưa có ý). Chỉ trả về JSON hợp lệ theo dạng: {\"transcribed_text\":\"(chỉ điền nếu có ảnh chữ viết tay)\",\"items\":[{\"criterion_id\":\"c_1\",\"status\":\"met\",\"earned\":0.5,\"reason\":\"Lý do ngắn gọn tiếng Việt\"}],\"overall_comment\":\"Nhận xét gợi ý ngắn gọn tiếng Việt\"}.";

  try {
    if (targetType === "exam_attempt_question") {
      const attemptId = String(body.attempt_id || "").trim();
      const questionId = String(body.question_id || "").trim();
      if (!attemptId || !questionId) {
        return NextResponse.json({ error: "Thiếu attempt_id hoặc question_id." }, { status: 400 });
      }

      const row = db
        .prepare(
          `SELECT a.id, a.detail_json, e.owner_id, e.subject
           FROM exam_attempts a
           JOIN exams e ON e.id = a.exam_id
           WHERE a.id = ?`
        )
        .get(attemptId) as { id: string; detail_json: string; owner_id: string; subject: string } | undefined;

      if (!row) return NextResponse.json({ error: "Không tìm thấy bài làm." }, { status: 404 });
      if (row.owner_id !== user.id) {
        return NextResponse.json({ error: "Không có quyền chấm bài làm này." }, { status: 403 });
      }

      const rubric = getRubric(user.id, "exam_question", questionId);
      if (!rubric || rubric.criteria.length === 0) {
        return NextResponse.json(
          { error: "Chưa có ba-rem cho câu này. Hãy tạo ba-rem trước khi chạy AI." },
          { status: 400 }
        );
      }

      const qRow = db
        .prepare("SELECT stem_text, explanation_text FROM questions WHERE id = ?")
        .get(questionId) as { stem_text?: string; explanation_text?: string } | undefined;

      const details = JSON.parse(row.detail_json || "[]") as Record<string, unknown>[];
      const det = details.find((d) => String(d.question_id) === questionId);
      const studentAns = typeof det?.user_answer === "string" ? det.user_answer.trim() : "";
      if (!studentAns) {
        return NextResponse.json(
          { error: "Thí sinh chưa nhập nội dung cho câu hỏi này." },
          { status: 400 }
        );
      }

      const userPrompt = [
        `Môn học: ${row.subject || "Tổng hợp"}`,
        `Đề bài: ${(qRow?.stem_text || "").slice(0, 1500)}`,
        qRow?.explanation_text ? `Gợi ý đáp án gốc: ${qRow.explanation_text.slice(0, 800)}` : "",
        `Ma trận ba-rem (tổng tối đa ${rubric.max_points}đ):\n${JSON.stringify(rubric.criteria)}`,
        `Bài làm của thí sinh:\n${studentAns.slice(0, 5000)}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const aiRes = await callUserGeminiJson<{
        items?: unknown;
        overall_comment?: string;
      }>({
        userId: user.id,
        kind: "rubric_grade_exam",
        systemPrompt,
        userPrompt,
        forceRefresh: Boolean(body.force),
      });

      const reconciled = reconcileAiItemsWithRubric(
        aiRes.data?.items,
        rubric.criteria,
        rubric.max_points
      );

      const draft = upsertGradingDraft({
        ownerId: user.id,
        targetType: "exam_attempt_question",
        targetId: `${attemptId}:${questionId}`,
        rubricId: rubric.id,
        model: aiRes.model,
        suggestedScore: reconciled.suggested_score,
        maxPoints: rubric.max_points,
        items: reconciled.items,
        overallComment: String(aiRes.data?.overall_comment || ""),
        status: "pending",
      });

      return NextResponse.json({
        draft,
        model: aiRes.model,
        cached: aiRes.cached,
        total_tokens: aiRes.total_tokens,
      });
    }

    if (targetType === "assignment_submission") {
      const assignmentId = String(body.assignment_id || "").trim();
      const submissionId = String(body.submission_id || "").trim();
      if (!assignmentId || !submissionId) {
        return NextResponse.json({ error: "Thiếu assignment_id hoặc submission_id." }, { status: 400 });
      }

      const aRow = db
        .prepare("SELECT id, owner_id, title, subject, description FROM assignments WHERE id = ?")
        .get(assignmentId) as
        | { id: string; owner_id: string; title: string; subject: string; description: string }
        | undefined;
      if (!aRow) return NextResponse.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
      if (aRow.owner_id !== user.id) {
        return NextResponse.json({ error: "Không có quyền chấm bài tập này." }, { status: 403 });
      }

      const rubric = getRubric(user.id, "assignment", assignmentId);
      if (!rubric || rubric.criteria.length === 0) {
        return NextResponse.json(
          { error: "Chưa có ba-rem cho bài tập này. Hãy nhấn \"Ba-rem chấm điểm\" trước." },
          { status: 400 }
        );
      }

      const sRow = db
        .prepare(
          "SELECT id, content_text, attachments_json FROM assignment_submissions WHERE id = ? AND assignment_id = ?"
        )
        .get(submissionId, assignmentId) as
        | { id: string; content_text: string; attachments_json: string }
        | undefined;
      if (!sRow) return NextResponse.json({ error: "Không tìm thấy bài nộp." }, { status: 404 });

      let attachments: AssignmentAttachment[] = [];
      try {
        attachments = JSON.parse(sRow.attachments_json || "[]");
      } catch {}
      const visionImages = readAssignmentImagesForVision(attachments);
      const studentText = String(sRow.content_text || "").trim();

      if (!studentText && visionImages.length === 0) {
        return NextResponse.json(
          { error: "Bài nộp không có nội dung văn bản hoặc ảnh bài làm để AI đọc." },
          { status: 400 }
        );
      }

      const userPrompt = [
        `Bài tập: ${aRow.title} (${aRow.subject || "Tổng hợp"})`,
        aRow.description ? `Yêu cầu đề bài: ${aRow.description.slice(0, 1500)}` : "",
        `Ma trận ba-rem (tổng tối đa ${rubric.max_points}đ):\n${JSON.stringify(rubric.criteria)}`,
        studentText ? `Nội dung chữ học sinh nộp:\n${studentText.slice(0, 5000)}` : "Học sinh nộp bài qua ảnh chụp viết tay đính kèm. Hãy chép lại nội dung đọc được vào trường transcribed_text trước khi đối chiếu ba-rem.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const aiRes = await callUserGeminiJson<{
        transcribed_text?: string;
        items?: unknown;
        overall_comment?: string;
      }>({
        userId: user.id,
        kind: visionImages.length > 0 ? "rubric_grade_vision" : "rubric_grade_assignment",
        systemPrompt,
        userPrompt,
        images: visionImages,
        forceRefresh: Boolean(body.force),
      });

      const reconciled = reconcileAiItemsWithRubric(
        aiRes.data?.items,
        rubric.criteria,
        rubric.max_points
      );

      const draft = upsertGradingDraft({
        ownerId: user.id,
        targetType: "assignment_submission",
        targetId: submissionId,
        rubricId: rubric.id,
        model: aiRes.model,
        suggestedScore: reconciled.suggested_score,
        maxPoints: rubric.max_points,
        items: reconciled.items,
        overallComment: String(aiRes.data?.overall_comment || ""),
        transcribedText: String(aiRes.data?.transcribed_text || ""),
        status: "pending",
      });

      return NextResponse.json({
        draft,
        model: aiRes.model,
        cached: aiRes.cached,
        total_tokens: aiRes.total_tokens,
        vision_images_used: visionImages.length,
        switched_to_vision: aiRes.switched_to_vision,
      });
    }

    return NextResponse.json({ error: "target_type không hợp lệ." }, { status: 400 });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error("grade-rubric error:", err);
    return NextResponse.json({ error: "Không chạy được AI chấm gợi ý." }, { status: 500 });
  }
}
