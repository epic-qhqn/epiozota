import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const UpdateBankSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(),
  subject: z.string().trim().max(80).optional(),
  grade_level: z.string().trim().max(60).optional(),
  description: z.string().trim().max(500).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const db = getDb();
  const bank = db
    .prepare("SELECT * FROM question_banks WHERE id = ? AND owner_id = ?")
    .get(id, user.id) as Record<string, unknown> | undefined;
  if (!bank) return NextResponse.json({ error: "Không tìm thấy ngân hàng." }, { status: 404 });

  const rows = db
    .prepare("SELECT topic, type, cognitive_level FROM bank_questions WHERE bank_id = ?")
    .all(id) as { topic: string; type: string; cognitive_level: string }[];

  const byType: Record<string, number> = { mcq: 0, true_false: 0, short_answer: 0, essay: 0 };
  const byLevel: Record<string, number> = { NB: 0, TH: 0, VD: 0, VDC: 0 };
  const byTopic: Record<string, number> = {};
  for (const r of rows) {
    byType[r.type] = (byType[r.type] || 0) + 1;
    const lvl = (r.cognitive_level || "NB").toUpperCase();
    byLevel[lvl] = (byLevel[lvl] || 0) + 1;
    const topic = r.topic || "Chung";
    byTopic[topic] = (byTopic[topic] || 0) + 1;
  }

  return NextResponse.json({
    bank,
    topics: Object.keys(byTopic).sort((a, b) => a.localeCompare(b, "vi")),
    stats: {
      total: rows.length,
      by_type: byType,
      by_level: byLevel,
      by_topic: byTopic,
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền sửa ngân hàng." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = UpdateBankSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const cur = db
    .prepare("SELECT * FROM question_banks WHERE id = ? AND owner_id = ?")
    .get(id, user.id) as Record<string, unknown> | undefined;
  if (!cur) return NextResponse.json({ error: "Không tìm thấy ngân hàng." }, { status: 404 });

  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE question_banks
     SET name = ?, subject = ?, grade_level = ?, description = ?, updated_at = ?
     WHERE id = ? AND owner_id = ?`
  ).run(
    d.name ?? String(cur.name),
    d.subject ?? String(cur.subject),
    d.grade_level !== undefined ? d.grade_level : String(cur.grade_level || ""),
    d.description !== undefined ? d.description : String(cur.description || ""),
    now,
    id,
    user.id
  );

  const updated = db.prepare("SELECT * FROM question_banks WHERE id = ?").get(id);
  return NextResponse.json({ bank: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền xóa ngân hàng." }, { status: 403 });
  }

  const res = getDb()
    .prepare("DELETE FROM question_banks WHERE id = ? AND owner_id = ?")
    .run(id, user.id);
  if (res.changes === 0) return NextResponse.json({ error: "Không tìm thấy ngân hàng." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
