import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const ShareItemSchema = z.object({
  item_type: z.enum(["exam", "bank"]),
  item_id: z.string().min(1),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền chia sẻ." }, { status: 403 });
  }

  const db = getDb();
  const isMember = db
    .prepare("SELECT 1 FROM teacher_group_members WHERE group_id = ? AND user_id = ?")
    .get(id, user.id);
  if (!isMember) return NextResponse.json({ error: "Bạn không thuộc nhóm này." }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const parsed = ShareItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const { item_type, item_id } = parsed.data;
  if (item_type === "exam") {
    const own = db
      .prepare("SELECT id FROM exams WHERE id = ? AND owner_id = ?")
      .get(item_id, user.id);
    if (!own) return NextResponse.json({ error: "Không tìm thấy đề thi của bạn." }, { status: 404 });
  } else {
    const own = db
      .prepare("SELECT id FROM question_banks WHERE id = ? AND owner_id = ?")
      .get(item_id, user.id);
    if (!own) {
      return NextResponse.json({ error: "Không tìm thấy ngân hàng của bạn." }, { status: 404 });
    }
  }

  db.prepare(
    `INSERT OR IGNORE INTO teacher_group_items (id, group_id, item_type, item_id, shared_by, shared_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), id, item_type, item_id, user.id, new Date().toISOString());

  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const itemId = (new URL(req.url).searchParams.get("itemId") || "").trim();
  if (!itemId) return NextResponse.json({ error: "Thiếu itemId." }, { status: 400 });

  const db = getDb();
  const group = db.prepare("SELECT owner_id FROM teacher_groups WHERE id = ?").get(id) as
    | { owner_id: string }
    | undefined;
  const item = db
    .prepare("SELECT shared_by FROM teacher_group_items WHERE id = ? AND group_id = ?")
    .get(itemId, id) as { shared_by: string } | undefined;
  if (!group || !item) return NextResponse.json({ error: "Không tìm thấy mục." }, { status: 404 });
  if (group.owner_id !== user.id && item.shared_by !== user.id) {
    return NextResponse.json({ error: "Không có quyền gỡ mục này." }, { status: 403 });
  }

  db.prepare("DELETE FROM teacher_group_items WHERE id = ?").run(itemId);
  return NextResponse.json({ ok: true });
}
