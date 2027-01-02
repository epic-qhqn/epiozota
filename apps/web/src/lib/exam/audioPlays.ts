import { getDb } from "../db/sqlite";

export interface ConsumeAudioPlayResult {
  allowed: boolean;
  play_count: number;
  max_plays: number;
  remaining: number | null;
}

export function getAudioPlayCounts(
  examId: string,
  actorKey: string,
  attemptSeed: number
): Record<string, number> {
  const db = getDb();
  const safeSeed = Number.isFinite(attemptSeed) ? Math.floor(attemptSeed) : 0;
  const rows = db
    .prepare(
      `SELECT audio_id, play_count
       FROM exam_audio_plays
       WHERE exam_id = ? AND actor_key = ? AND attempt_seed = ?`
    )
    .all(examId, actorKey, safeSeed) as { audio_id: string; play_count: number }[];
  const out: Record<string, number> = {};
  for (const r of rows) {
    out[r.audio_id] = Number(r.play_count || 0);
  }
  return out;
}

export function consumeAudioPlay(params: {
  examId: string;
  actorKey: string;
  attemptSeed: number;
  audioId: string;
  maxPlays: number;
}): ConsumeAudioPlayResult {
  const db = getDb();
  const safeSeed = Number.isFinite(params.attemptSeed) ? Math.floor(params.attemptSeed) : 0;
  const safeMax = Number.isFinite(params.maxPlays) ? Math.max(0, Math.floor(params.maxPlays)) : 0;
  const now = new Date().toISOString();

  db.exec("BEGIN IMMEDIATE;");
  try {
    const existing = db
      .prepare(
        `SELECT play_count
         FROM exam_audio_plays
         WHERE exam_id = ? AND actor_key = ? AND attempt_seed = ? AND audio_id = ?`
      )
      .get(params.examId, params.actorKey, safeSeed, params.audioId) as
      | { play_count: number }
      | undefined;

    const current = Number(existing?.play_count || 0);
    if (safeMax > 0 && current >= safeMax) {
      db.exec("COMMIT;");
      return {
        allowed: false,
        play_count: current,
        max_plays: safeMax,
        remaining: 0,
      };
    }

    const next = current + 1;
    db.prepare(
      `INSERT INTO exam_audio_plays (exam_id, actor_key, attempt_seed, audio_id, play_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(exam_id, actor_key, attempt_seed, audio_id)
       DO UPDATE SET play_count = excluded.play_count, updated_at = excluded.updated_at`
    ).run(params.examId, params.actorKey, safeSeed, params.audioId, next, now);

    db.exec("COMMIT;");
    return {
      allowed: true,
      play_count: next,
      max_plays: safeMax,
      remaining: safeMax > 0 ? Math.max(0, safeMax - next) : null,
    };
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {}
    throw err;
  }
}
