import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const CreateBankSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên ngân hàng.").max(140),
  subject: z.string().trim().max(80).default("Tổng hợp"),
  grade_level: z.string().trim().max(60).default(""),
  description: z.string().trim().max(500).default(""),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ banks: [] });
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, owner_id, name, subject, grade_level, description, created_at, updated_at
       FROM question_banks
       WHERE owner_id = ?
       ORDER BY updated_at DESC`
    )
    .all(user.id) as Record<string, unknown>[];

  const statsRows = db
    .prepare(
      `SELECT bank_id, cognitive_level, topic, COUNT(*) AS c
       FROM bank_questions
       WHERE owner_id = ?
       GROUP BY bank_id, cognitive_level, topic`
    )
    .all(user.id) as { bank_id: string; cognitive_level: string; topic: string; c: number }[];

  const agg = new Map<
    string,
    { total: number; topics: Set<string>; levels: { NB: number; TH: number; VD: number; VDC: number } }
  >();
  for (const r of statsRows) {
    let entry = agg.get(r.bank_id);
    if (!entry) {
      entry = { total: 0, topics: new Set(), levels: { NB: 0, TH: 0, VD: 0, VDC: 0 } };
      agg.set(r.bank_id, entry);
    }
    entry.total += Number(r.c || 0);
    if (r.topic) entry.topics.add(r.topic);
    const lvl = (r.cognitive_level || "NB").toUpperCase();
    if (lvl === "NB" || lvl === "TH" || lvl === "VD" || lvl === "VDC") {
      entry.levels[lvl] += Number(r.c || 0);
    } else {
      entry.levels.NB += Number(r.c || 0);
    }
  }

  const banks = rows.map((b) => {
    const id = String(b.id);
    const s = agg.get(id);
    return {
      ...b,
      question_count: s?.total ?? 0,
      topic_count: s?.topics.size ?? 0,
      level_counts: s?.levels ?? { NB: 0, TH: 0, VD: 0, VDC: 0 },
    };
  });

  return NextResponse.json({ banks });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền tạo ngân hàng câu hỏi." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CreateBankSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const d = parsed.data;
  getDb()
    .prepare(
      `INSERT INTO question_banks (id, owner_id, name, subject, grade_level, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, user.id, d.name, d.subject || "Tổng hợp", d.grade_level, d.description, now, now);

  return NextResponse.json(
    {
      bank: {
        id,
        owner_id: user.id,
        name: d.name,
        subject: d.subject || "Tổng hợp",
        grade_level: d.grade_level,
        description: d.description,
        question_count: 0,
        topic_count: 0,
        level_counts: { NB: 0, TH: 0, VD: 0, VDC: 0 },
        created_at: now,
        updated_at: now,
      },
    },
    { status: 201 }
  );
}
