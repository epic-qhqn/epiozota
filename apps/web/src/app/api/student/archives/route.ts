import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const ArchiveSchema = z.object({
  item_type: z.enum(["exam", "assignment", "course"]),
  item_id: z.string().trim().min(1).max(120),
  archived: z.boolean(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ archives: [] });
  const rows = getDb()
    .prepare("SELECT item_type, item_id, created_at FROM student_archives WHERE user_id = ?")
    .all(user.id);
  return NextResponse.json({ archives: rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const parsed = ArchiveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const { item_type, item_id, archived } = parsed.data;
  if (archived) {
    db.prepare(
      `INSERT OR IGNORE INTO student_archives (user_id, item_type, item_id, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(user.id, item_type, item_id, new Date().toISOString());
  } else {
    db.prepare(
      "DELETE FROM student_archives WHERE user_id = ? AND item_type = ? AND item_id = ?"
    ).run(user.id, item_type, item_id);
  }

  const rows = db
    .prepare("SELECT item_type, item_id FROM student_archives WHERE user_id = ?")
    .all(user.id) as { item_type: string; item_id: string }[];
  return NextResponse.json({
    ok: true,
    archived_keys: rows.map((r) => `${r.item_type}:${r.item_id}`),
  });
}
