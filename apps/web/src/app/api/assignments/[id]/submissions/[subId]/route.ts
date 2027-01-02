import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { createNotification } from "@/lib/notifications";

const GradeSchema = z.object({
  score: z.number().min(0).max(100),
  max_score: z.number().positive().max(100).default(10),
  teacher_comment: z.string().max(2000).default(""),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; subId: string }> }
) {
  const { id, subId } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.id, s.assignment_id, s.user_id, a.owner_id, a.title, a.code
       FROM assignment_submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.id = ? AND (a.id = ? OR LOWER(a.code) = LOWER(?))`
    )
    .get(subId, id, id) as
    | {
        id: string;
        assignment_id: string;
        user_id: string | null;
        owner_id: string;
        title: string;
        code: string;
      }
    | undefined;

  if (!row) return NextResponse.json({ error: "Không tìm thấy bài nộp." }, { status: 404 });
  if (row.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền chấm bài nộp này." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = GradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Điểm không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const clampedScore = Math.round(Math.min(d.max_score, Math.max(0, d.score)) * 100) / 100;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE assignment_submissions
     SET score = ?, max_score = ?, teacher_comment = ?, status = 'graded', graded_at = ?
     WHERE id = ?`
  ).run(clampedScore, d.max_score, d.teacher_comment, now, row.id);

  if (row.user_id && row.user_id !== user.id) {
    createNotification({
      userId: row.user_id,
      type: "grade",
      title: "Giáo viên đã chấm bài tập",
      body: `${row.title} - Điểm: ${clampedScore}/${d.max_score}`,
      link: `/assignment/${row.code}`,
    });
  }

  return NextResponse.json({
    ok: true,
    submission: {
      id: row.id,
      score: clampedScore,
      max_score: d.max_score,
      teacher_comment: d.teacher_comment,
      status: "graded",
      graded_at: now,
    },
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; subId: string }> }
) {
  const { id, subId } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.id, a.owner_id
       FROM assignment_submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.id = ? AND (a.id = ? OR LOWER(a.code) = LOWER(?))`
    )
    .get(subId, id, id) as { id: string; owner_id: string } | undefined;

  if (!row) return NextResponse.json({ error: "Không tìm thấy bài nộp." }, { status: 404 });
  if (row.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền xóa bài nộp này." }, { status: 403 });
  }

  db.prepare("DELETE FROM assignment_submissions WHERE id = ?").run(row.id);
  return NextResponse.json({ ok: true });
}
