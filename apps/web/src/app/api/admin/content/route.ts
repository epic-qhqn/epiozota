import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/admin/adminService";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const ModerateSchema = z.object({
  type: z.enum(["exam", "assignment"]),
  id: z.string().trim().min(1),
  status: z.enum(["draft", "published"]),
});

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 }) };
  if (!user.is_admin) {
    return {
      error: NextResponse.json({ error: "Chỉ quản trị viên mới được truy cập." }, { status: 403 }),
    };
  }
  return { user };
}

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const url = new URL(req.url);
  const type = (url.searchParams.get("type") || "exams").trim();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const db = getDb();

  if (type === "assignments") {
    const rows = db
      .prepare(
        `SELECT a.id, a.code, a.title, a.subject, a.grade_level, a.status, a.created_at,
                u.display_name AS owner_name, u.email AS owner_email,
                (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS count_value
         FROM assignments a
         LEFT JOIN users u ON u.id = a.owner_id
         ORDER BY a.created_at DESC
         LIMIT 200`
      )
      .all() as Record<string, unknown>[];
    const items = q
      ? rows.filter((r) =>
          `${r.title} ${r.code} ${r.owner_email || ""} ${r.owner_name || ""}`
            .toLowerCase()
            .includes(q)
        )
      : rows;
    return NextResponse.json({ items });
  }

  if (type === "classes") {
    const rows = db
      .prepare(
        `SELECT c.id, c.name AS title, c.grade, c.school_year, c.join_code AS code, c.created_at,
                u.display_name AS owner_name, u.email AS owner_email,
                (SELECT COUNT(*) FROM classroom_students s WHERE s.classroom_id = c.id) AS count_value
         FROM classrooms c
         LEFT JOIN users u ON u.id = c.owner_id
         ORDER BY c.created_at DESC
         LIMIT 200`
      )
      .all() as Record<string, unknown>[];
    const items = q
      ? rows.filter((r) =>
          `${r.title} ${r.code} ${r.owner_email || ""} ${r.owner_name || ""}`
            .toLowerCase()
            .includes(q)
        )
      : rows;
    return NextResponse.json({ items });
  }

  const rows = db
    .prepare(
      `SELECT e.id, e.code, e.title, e.subject, e.total_questions, e.status, e.created_at,
              u.display_name AS owner_name, u.email AS owner_email,
              (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = e.id) AS count_value
       FROM exams e
       LEFT JOIN users u ON u.id = e.owner_id
       ORDER BY e.created_at DESC
       LIMIT 200`
    )
    .all() as Record<string, unknown>[];
  const items = q
    ? rows.filter((r) =>
        `${r.title} ${r.code} ${r.owner_email || ""} ${r.owner_name || ""}`
          .toLowerCase()
          .includes(q)
      )
    : rows;
  return NextResponse.json({ items });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => ({}));
  const parsed = ModerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const db = getDb();
  const table = parsed.data.type === "exam" ? "exams" : "assignments";
  const row = db
    .prepare(`SELECT id, title FROM ${table} WHERE id = ?`)
    .get(parsed.data.id) as { id: string; title: string } | undefined;
  if (!row) return NextResponse.json({ error: "Không tìm thấy nội dung." }, { status: 404 });

  db.prepare(`UPDATE ${table} SET status = ?, updated_at = ? WHERE id = ?`).run(
    parsed.data.status,
    new Date().toISOString(),
    row.id
  );

  logAdminAction({
    adminId: auth.user.id,
    adminEmail: auth.user.email,
    action: "moderate_content",
    targetType: parsed.data.type,
    targetId: row.id,
    targetLabel: row.title,
    details: { status: parsed.data.status },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const url = new URL(req.url);
  const type = (url.searchParams.get("type") || "").trim();
  const id = (url.searchParams.get("id") || "").trim();
  if (!id || !["exam", "assignment", "class"].includes(type)) {
    return NextResponse.json({ error: "Thiếu tham số hợp lệ." }, { status: 400 });
  }

  const db = getDb();
  const table =
    type === "exam" ? "exams" : type === "assignment" ? "assignments" : "classrooms";
  const nameCol = type === "class" ? "name" : "title";
  const row = db
    .prepare(`SELECT id, ${nameCol} AS label FROM ${table} WHERE id = ?`)
    .get(id) as { id: string; label: string } | undefined;
  if (!row) return NextResponse.json({ error: "Không tìm thấy nội dung." }, { status: 404 });

  db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
  logAdminAction({
    adminId: auth.user.id,
    adminEmail: auth.user.email,
    action: "delete_content",
    targetType: type,
    targetId: id,
    targetLabel: row.label,
  });

  return NextResponse.json({ ok: true });
}
