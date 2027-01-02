import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { generateJoinCode, getDb } from "@/lib/db/sqlite";

const CreateGroupSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên nhóm.").max(120),
  description: z.string().trim().max(400).default(""),
});

function createUniqueGroupCode(): string {
  const db = getDb();
  let code = generateJoinCode();
  for (let i = 0; i < 12; i++) {
    const exists = db
      .prepare("SELECT id FROM teacher_groups WHERE UPPER(join_code) = UPPER(?)")
      .get(code);
    if (!exists) return code;
    code = generateJoinCode();
  }
  return code;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ groups: [] });
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không thể truy cập nhóm giáo viên." },
      { status: 403 }
    );
  }

  const db = getDb();
  const groupRows = db
    .prepare(
      `SELECT g.*, u.display_name AS owner_name, m.role AS my_role
       FROM teacher_groups g
       JOIN teacher_group_members m ON m.group_id = g.id AND m.user_id = ?
       LEFT JOIN users u ON u.id = g.owner_id
       ORDER BY g.created_at DESC`
    )
    .all(user.id) as Record<string, unknown>[];

  const groups = groupRows.map((g) => {
    const gid = String(g.id);
    const members = db
      .prepare(
        `SELECT m.user_id, m.role, u.display_name, u.email
         FROM teacher_group_members m
         JOIN users u ON u.id = m.user_id
         WHERE m.group_id = ?
         ORDER BY m.role DESC, u.display_name ASC`
      )
      .all(gid) as { user_id: string; role: string; display_name: string; email: string }[];

    const rawItems = db
      .prepare(
        `SELECT i.id, i.item_type, i.item_id, i.shared_by, i.shared_at, u.display_name AS shared_by_name
         FROM teacher_group_items i
         LEFT JOIN users u ON u.id = i.shared_by
         WHERE i.group_id = ?
         ORDER BY i.shared_at DESC`
      )
      .all(gid) as Record<string, unknown>[];

    const items = rawItems.map((it) => {
      const iType = String(it.item_type);
      const iId = String(it.item_id);
      let title = "Tài nguyên";
      let code = "";
      if (iType === "exam") {
        const e = db.prepare("SELECT title, code FROM exams WHERE id = ?").get(iId) as
          | { title: string; code: string }
          | undefined;
        if (e) {
          title = e.title;
          code = e.code;
        }
      } else if (iType === "bank") {
        const b = db.prepare("SELECT name FROM question_banks WHERE id = ?").get(iId) as
          | { name: string }
          | undefined;
        if (b) title = b.name;
      }
      return {
        id: String(it.id),
        item_type: iType,
        item_id: iId,
        title,
        code,
        shared_by: String(it.shared_by),
        shared_by_name: it.shared_by_name ? String(it.shared_by_name) : "Giáo viên",
        shared_at: String(it.shared_at),
      };
    });

    return {
      id: gid,
      owner_id: String(g.owner_id),
      owner_name: g.owner_name ? String(g.owner_name) : "Giáo viên",
      name: String(g.name),
      description: String(g.description || ""),
      join_code: String(g.join_code),
      my_role: g.owner_id === user.id ? "owner" : "member",
      member_count: members.length,
      item_count: items.length,
      members,
      items,
      created_at: String(g.created_at),
    };
  });

  return NextResponse.json({ groups });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền tạo nhóm giáo viên." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CreateGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const id = crypto.randomUUID();
  const joinCode = createUniqueGroupCode();
  const now = new Date().toISOString();

  db.prepare("BEGIN").run();
  try {
    db.prepare(
      `INSERT INTO teacher_groups (id, owner_id, name, description, join_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, user.id, parsed.data.name, parsed.data.description, joinCode, now);
    db.prepare(
      `INSERT INTO teacher_group_members (group_id, user_id, role, joined_at)
       VALUES (?, ?, 'owner', ?)`
    ).run(id, user.id, now);
    db.prepare("COMMIT").run();
  } catch (err) {
    db.prepare("ROLLBACK").run();
    console.error("create teacher group error:", err);
    return NextResponse.json({ error: "Không tạo được nhóm." }, { status: 500 });
  }

  return NextResponse.json(
    {
      group: {
        id,
        owner_id: user.id,
        name: parsed.data.name,
        description: parsed.data.description,
        join_code: joinCode,
        member_count: 1,
        item_count: 0,
        created_at: now,
      },
    },
    { status: 201 }
  );
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const id = (new URL(req.url).searchParams.get("id") || "").trim();
  if (!id) return NextResponse.json({ error: "Thiếu id." }, { status: 400 });

  const db = getDb();
  const g = db.prepare("SELECT id, owner_id FROM teacher_groups WHERE id = ?").get(id) as
    | { id: string; owner_id: string }
    | undefined;
  if (!g) return NextResponse.json({ error: "Không tìm thấy nhóm." }, { status: 404 });

  if (g.owner_id === user.id) {
    db.prepare("DELETE FROM teacher_groups WHERE id = ?").run(id);
  } else {
    db.prepare("DELETE FROM teacher_group_members WHERE group_id = ? AND user_id = ?").run(
      id,
      user.id
    );
  }
  return NextResponse.json({ ok: true });
}
