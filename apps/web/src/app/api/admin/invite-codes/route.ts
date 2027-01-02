import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/admin/adminService";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const CreateCodeSchema = z.object({
  code: z.string().trim().max(32).optional(),
  label: z.string().trim().max(120).default(""),
  max_uses: z.number().int().min(0).max(10000).default(10),
  expires_at: z.string().nullable().optional(),
});

const UpdateCodeSchema = z.object({
  code: z.string().trim().min(1),
  label: z.string().trim().max(120).optional(),
  max_uses: z.number().int().min(0).max(10000).optional(),
  is_active: z.boolean().optional(),
  expires_at: z.string().nullable().optional(),
});

function genInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 }) };
  if (!user.is_admin) {
    return {
      error: NextResponse.json(
        { error: "Chỉ quản trị viên mới được truy cập." },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const db = getDb();
  const codes = db
    .prepare(
      `SELECT code, label, max_uses, used_count, is_active, expires_at, created_at
       FROM teacher_invite_codes
       ORDER BY created_at DESC`
    )
    .all() as Record<string, unknown>[];

  const userRows = db
    .prepare(
      `SELECT id, email, display_name, used_invite_code, created_at
       FROM users
       WHERE used_invite_code IS NOT NULL AND used_invite_code != ''
       ORDER BY created_at DESC`
    )
    .all() as {
    id: string;
    email: string;
    display_name: string;
    used_invite_code: string;
    created_at: string;
  }[];

  const usersByCode = new Map<string, typeof userRows>();
  for (const u of userRows) {
    const key = u.used_invite_code.toUpperCase();
    const arr = usersByCode.get(key) || [];
    arr.push(u);
    usersByCode.set(key, arr);
  }

  return NextResponse.json({
    invite_codes: codes.map((c) => {
      const code = String(c.code);
      return {
        code,
        label: String(c.label || ""),
        max_uses: Number(c.max_uses || 0),
        used_count: Number(c.used_count || 0),
        is_active: Boolean(c.is_active),
        expires_at: c.expires_at ? String(c.expires_at) : null,
        created_at: String(c.created_at),
        users: usersByCode.get(code.toUpperCase()) || [],
      };
    }),
  });
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => ({}));
  const parsed = CreateCodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const d = parsed.data;
  const code = (d.code ? d.code.replace(/[^a-zA-Z0-9_-]/g, "") : genInviteCode()).toUpperCase();
  if (code.length < 3) {
    return NextResponse.json({ error: "Mã mời phải có ít nhất 3 ký tự." }, { status: 400 });
  }

  const exists = db
    .prepare("SELECT code FROM teacher_invite_codes WHERE UPPER(code) = UPPER(?)")
    .get(code);
  if (exists) {
    return NextResponse.json({ error: `Mã mời "${code}" đã tồn tại.` }, { status: 409 });
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO teacher_invite_codes (code, label, max_uses, used_count, is_active, expires_at, created_by, created_at)
     VALUES (?, ?, ?, 0, 1, ?, ?, ?)`
  ).run(code, d.label, d.max_uses, d.expires_at || null, auth.user.id, now);

  logAdminAction({
    adminId: auth.user.id,
    adminEmail: auth.user.email,
    action: "create_invite_code",
    targetType: "invite_code",
    targetId: code,
    targetLabel: code,
    details: { label: d.label, max_uses: d.max_uses, expires_at: d.expires_at || null },
  });

  return NextResponse.json(
    {
      invite_code: {
        code,
        label: d.label,
        max_uses: d.max_uses,
        used_count: 0,
        is_active: true,
        expires_at: d.expires_at || null,
        created_at: now,
        users: [],
      },
    },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => ({}));
  const parsed = UpdateCodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const d = parsed.data;
  const cur = db
    .prepare("SELECT * FROM teacher_invite_codes WHERE UPPER(code) = UPPER(?)")
    .get(d.code) as Record<string, unknown> | undefined;
  if (!cur) return NextResponse.json({ error: "Không tìm thấy mã mời." }, { status: 404 });

  db.prepare(
    `UPDATE teacher_invite_codes
     SET label = ?, max_uses = ?, is_active = ?, expires_at = ?
     WHERE code = ?`
  ).run(
    d.label !== undefined ? d.label : String(cur.label || ""),
    d.max_uses !== undefined ? d.max_uses : Number(cur.max_uses || 0),
    d.is_active !== undefined ? (d.is_active ? 1 : 0) : Number(cur.is_active ? 1 : 0),
    d.expires_at !== undefined ? d.expires_at : (cur.expires_at as string | null),
    String(cur.code)
  );

  logAdminAction({
    adminId: auth.user.id,
    adminEmail: auth.user.email,
    action: "update_invite_code",
    targetType: "invite_code",
    targetId: String(cur.code),
    targetLabel: String(cur.code),
    details: { is_active: d.is_active, max_uses: d.max_uses, label: d.label },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const code = (new URL(req.url).searchParams.get("code") || "").trim();
  if (!code) return NextResponse.json({ error: "Thiếu code." }, { status: 400 });

  getDb()
    .prepare("DELETE FROM teacher_invite_codes WHERE UPPER(code) = UPPER(?)")
    .run(code);

  logAdminAction({
    adminId: auth.user.id,
    adminEmail: auth.user.email,
    action: "delete_invite_code",
    targetType: "invite_code",
    targetId: code.toUpperCase(),
    targetLabel: code.toUpperCase(),
  });

  return NextResponse.json({ ok: true });
}
