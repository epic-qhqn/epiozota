import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getUploadsDir } from "@/lib/db/sqlite";
import { getParserBaseUrl, loadExamByIdOrCode } from "@/lib/exam/exams";

const ExportRequestSchema = z.object({
  papers: z
    .array(
      z.object({
        code: z.string().min(1).max(32),
        groups: z.array(z.any()).default([]),
        answerKey: z
          .array(
            z.object({
              section: z.string().default(""),
              number: z.number(),
              type: z.string().default("MCQ"),
              answer: z.string().default(""),
            })
          )
          .default([]),
      })
    )
    .min(1, "Cần ít nhất 1 mã đề.")
    .max(30, "Tối đa 30 mã đề mỗi lần xuất."),
  include_answer_key: z.boolean().default(true),
  highlight_answers: z.boolean().default(false),
  output_mode: z.enum(["single_docx", "zip_per_code"]).default("single_docx"),
  school_name: z.string().trim().max(160).default(""),
});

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
    return NextResponse.json({ error: "Bạn không có quyền xuất đề này." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = ExportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu xuất file không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const payload = {
    exam_title: exam.title,
    subject: exam.subject,
    duration_min: exam.duration_min,
    school_name: d.school_name,
    header_note: exam.config.header_note || "",
    include_answer_key: d.include_answer_key,
    highlight_answers: d.highlight_answers,
    output_mode: d.output_mode,
    uploads_root: getUploadsDir(),
    papers: d.papers.map((p) => ({
      code: p.code,
      groups: p.groups,
      answer_key: p.answerKey,
    })),
  };

  try {
    const parserRes = await fetch(`${getParserBaseUrl()}/export-docx`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!parserRes.ok) {
      const errData = await parserRes.json().catch(() => ({ detail: "Không xuất được file Word." }));
      return NextResponse.json(
        { error: errData.detail || "Không xuất được file Word." },
        { status: parserRes.status }
      );
    }

    const buf = await parserRes.arrayBuffer();
    const ext = d.output_mode === "zip_per_code" ? "zip" : "docx";
    const contentType =
      parserRes.headers.get("content-type") ||
      (ext === "zip"
        ? "application/zip"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="de-tron-${exam.code}.${ext}"`,
      },
    });
  } catch (err) {
    console.error("export-docx proxy error:", err);
    return NextResponse.json(
      { error: "Không kết nối được Python Parser Service (cổng 8001) để xuất Word." },
      { status: 502 }
    );
  }
}
