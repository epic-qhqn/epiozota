import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { loadExamByIdOrCode } from "@/lib/exam/exams";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const exam = loadExamByIdOrCode(id, false);
  if (!exam) {
    return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  }

  const isOwner = Boolean(user && user.id === exam.owner_id);
  if (exam.config.hide_leaderboard && !isOwner) {
    return NextResponse.json(
      { error: "Bảng xếp hạng đã được ẩn cho đề thi này.", hidden: true },
      { status: 403 }
    );
  }

  const isClosed = exam.config.close_at
    ? new Date(exam.config.close_at).getTime() <= Date.now()
    : false;
  const canShowScore =
    isOwner ||
    exam.config.show_score_policy === "after_submit" ||
    (exam.config.show_score_policy === "after_close" && isClosed);

  if (!canShowScore) {
    return NextResponse.json(
      { error: "Bảng xếp hạng chưa mở do đề thi đang ẩn điểm.", hidden: true },
      { status: 403 }
    );
  }

  const rows = getDb()
    .prepare(
      `SELECT id, user_id, participant_name, score, max_score, started_at, submitted_at
       FROM exam_attempts
       WHERE exam_id = ? AND status = 'submitted' AND score IS NOT NULL`
    )
    .all(exam.id) as {
    id: string;
    user_id: string | null;
    participant_name: string;
    score: number;
    max_score: number;
    started_at: string;
    submitted_at: string;
  }[];

  interface Entry {
    attempt_id: string;
    participant_name: string;
    score: number;
    max_score: number;
    duration_seconds: number | null;
    submitted_at: string;
  }

  const bestByKey = new Map<string, Entry>();
  for (const r of rows) {
    const key = r.user_id
      ? `u:${r.user_id}`
      : `g:${(r.participant_name || "").trim().toLowerCase()}`;
    const startedMs = r.started_at ? new Date(r.started_at).getTime() : NaN;
    const submittedMs = r.submitted_at ? new Date(r.submitted_at).getTime() : NaN;
    const dur =
      Number.isFinite(startedMs) && Number.isFinite(submittedMs) && submittedMs >= startedMs
        ? Math.max(0, Math.round((submittedMs - startedMs) / 1000))
        : null;

    const candidate: Entry = {
      attempt_id: r.id,
      participant_name: r.participant_name || "Thí sinh",
      score: Number(r.score || 0),
      max_score: Number(r.max_score || 0),
      duration_seconds: dur,
      submitted_at: r.submitted_at,
    };

    const prev = bestByKey.get(key);
    if (!prev) {
      bestByKey.set(key, candidate);
      continue;
    }
    const prevDur = prev.duration_seconds ?? Number.MAX_SAFE_INTEGER;
    const curDur = candidate.duration_seconds ?? Number.MAX_SAFE_INTEGER;
    if (
      candidate.score > prev.score ||
      (candidate.score === prev.score && curDur < prevDur) ||
      (candidate.score === prev.score &&
        curDur === prevDur &&
        candidate.submitted_at < prev.submitted_at)
    ) {
      bestByKey.set(key, candidate);
    }
  }

  const leaderboard = Array.from(bestByKey.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const ad = a.duration_seconds ?? Number.MAX_SAFE_INTEGER;
      const bd = b.duration_seconds ?? Number.MAX_SAFE_INTEGER;
      if (ad !== bd) return ad - bd;
      return a.submitted_at.localeCompare(b.submitted_at);
    })
    .slice(0, 20)
    .map((item, idx) => ({ rank: idx + 1, ...item }));

  return NextResponse.json({ leaderboard });
}
