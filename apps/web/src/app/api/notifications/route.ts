import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const PatchSchema = z.object({
  action: z.enum(["mark_read", "mark_all_read"]),
  id: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ notifications: [], unread_count: 0 });
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, type, title, body, link, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 30`
    )
    .all(user.id) as Record<string, unknown>[];

  const unreadRow = db
    .prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0")
    .get(user.id) as { c: number };

  return NextResponse.json({
    notifications: rows.map((r) => ({
      id: String(r.id),
      type: String(r.type || "info"),
      title: String(r.title),
      body: String(r.body || ""),
      link: String(r.link || ""),
      is_read: Boolean(r.is_read),
      created_at: String(r.created_at),
    })),
    unread_count: Number(unreadRow?.c || 0),
  });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const db = getDb();
  if (parsed.data.action === "mark_all_read") {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0").run(
      user.id
    );
  } else if (parsed.data.id) {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?").run(
      parsed.data.id,
      user.id
    );
  }

  const unreadRow = db
    .prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0")
    .get(user.id) as { c: number };

  return NextResponse.json({ ok: true, unread_count: Number(unreadRow?.c || 0) });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const url = new URL(req.url);
  const id = (url.searchParams.get("id") || "").trim();
  const readOnly = url.searchParams.get("readOnly") === "1";
  const db = getDb();

  if (id) {
    db.prepare("DELETE FROM notifications WHERE id = ? AND user_id = ?").run(id, user.id);
  } else if (readOnly) {
    db.prepare("DELETE FROM notifications WHERE user_id = ? AND is_read = 1").run(user.id);
  } else {
    db.prepare("DELETE FROM notifications WHERE user_id = ?").run(user.id);
  }

  return NextResponse.json({ ok: true });
}
