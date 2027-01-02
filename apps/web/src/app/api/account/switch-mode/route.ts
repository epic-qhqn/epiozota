import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeTeacherInviteCode } from "@/lib/auth/inviteCodes";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const SwitchModeSchema = z.object({
  mode: z.enum(["teacher", "student"]),
  invite_code: z.string().optional(),
  revoke_teacher: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = SwitchModeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const cur = db
    .prepare(
      `SELECT id, email, display_name, role, can_teach, is_admin, avatar_url, provider, created_at
       FROM users WHERE id = ?`
    )
    .get(user.id) as
    | {
        id: string;
        email: string;
        display_name: string;
        role: string;
        can_teach: number;
        is_admin: number;
        avatar_url: string | null;
        provider: string;
        created_at: string;
      }
    | undefined;

  if (!cur) {
    return NextResponse.json({ error: "Không tìm thấy tài khoản." }, { status: 404 });
  }

  const isAdmin = Boolean(cur.is_admin);
  let nextRole: "teacher" | "student" = parsed.data.mode;
  let nextCanTeach = Boolean(cur.can_teach || cur.role === "teacher" || isAdmin);

  if (parsed.data.revoke_teacher === true) {
    if (isAdmin) {
      return NextResponse.json(
        { error: "Tài khoản quản trị viên không thể bỏ quyền giáo viên." },
        { status: 403 }
      );
    }
    nextRole = "student";
    nextCanTeach = false;
    db.prepare("UPDATE users SET role = 'student', can_teach = 0 WHERE id = ?").run(cur.id);
  } else if (parsed.data.mode === "student") {
    nextRole = "student";
    db.prepare("UPDATE users SET role = 'student' WHERE id = ?").run(cur.id);
  } else {
    if (nextCanTeach) {
      nextRole = "teacher";
      db.prepare("UPDATE users SET role = 'teacher', can_teach = 1 WHERE id = ?").run(cur.id);
    } else {
      const check = consumeTeacherInviteCode(parsed.data.invite_code);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 403 });
      }
      nextRole = "teacher";
      nextCanTeach = true;
      db.prepare(
        "UPDATE users SET role = 'teacher', can_teach = 1, used_invite_code = ? WHERE id = ?"
      ).run(check.normalizedCode || null, cur.id);
    }
  }

  return NextResponse.json({
    user: {
      id: cur.id,
      email: cur.email,
      display_name: cur.display_name,
      role: nextRole,
      can_teach: nextCanTeach,
      is_admin: isAdmin,
      avatar_url: cur.avatar_url || null,
      provider: cur.provider || "local",
      created_at: cur.created_at,
    },
  });
}
