import { getDb } from "../db/sqlite";

export function consumeTeacherInviteCode(rawCode: string | undefined): {
  ok: boolean;
  error?: string;
  normalizedCode?: string;
} {
  const code = (rawCode || "").trim().toUpperCase();
  if (!code) {
    return {
      ok: false,
      error: "Vui lòng nhập mã mời giáo viên.",
    };
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT code, max_uses, used_count, is_active, expires_at
       FROM teacher_invite_codes
       WHERE UPPER(code) = UPPER(?)`
    )
    .get(code) as
    | {
        code: string;
        max_uses: number;
        used_count: number;
        is_active: number;
        expires_at: string | null;
      }
    | undefined;

  if (!row) {
    return {
      ok: false,
      error: "Mã mời giáo viên không tồn tại. Vui lòng liên hệ quản trị viên.",
    };
  }
  if (!row.is_active) {
    return {
      ok: false,
      error: "Mã mời này đã bị vô hiệu hóa.",
    };
  }
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return {
      ok: false,
      error: "Mã mời này đã hết hạn sử dụng.",
    };
  }
  if (row.max_uses > 0 && row.used_count >= row.max_uses) {
    return {
      ok: false,
      error: "Mã mời này đã hết lượt sử dụng.",
    };
  }

  db.prepare("UPDATE teacher_invite_codes SET used_count = used_count + 1 WHERE code = ?").run(
    row.code
  );
  return { ok: true, normalizedCode: row.code };
}
