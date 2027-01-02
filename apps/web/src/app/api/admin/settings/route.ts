import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSystemSettings, updateSystemSettings } from "@/lib/admin/adminService";
import { getCurrentUser } from "@/lib/auth/session";
import { getDataDir, getDb, getUploadsDir } from "@/lib/db/sqlite";

const UpdateSettingsSchema = z.object({
  allow_registration: z.boolean().optional(),
  ai_enabled: z.boolean().optional(),
  announcement_banner: z.string().max(400).optional(),
});

function getDirSizeBytes(dir: string): number {
  let total = 0;
  try {
    if (!fs.existsSync(dir)) return 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        total += getDirSizeBytes(full);
      } else {
        total += fs.statSync(full).size;
      }
    }
  } catch {
    return total;
  }
  return total;
}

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

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const dbPath = process.env.DATABASE_PATH
    ? path.resolve(process.env.DATABASE_PATH)
    : path.join(getDataDir(), "epiozota.db");
  let dbSizeKb = 0;
  try {
    if (fs.existsSync(dbPath)) {
      dbSizeKb = Math.round(fs.statSync(dbPath).size / 1024);
    }
  } catch {
    dbSizeKb = 0;
  }
  const uploadsSizeMb = Math.round((getDirSizeBytes(getUploadsDir()) / (1024 * 1024)) * 100) / 100;

  const aiAgg = getDb()
    .prepare(
      `SELECT COUNT(*) AS calls, COALESCE(SUM(total_tokens), 0) AS total_tokens
       FROM ai_usage_logs`
    )
    .get() as { calls: number; total_tokens: number };

  return NextResponse.json({
    settings: getSystemSettings(),
    metrics: {
      db_size_kb: dbSizeKb,
      uploads_size_mb: uploadsSizeMb,
      total_ai_calls: Number(aiAgg?.calls || 0),
      total_ai_tokens: Number(aiAgg?.total_tokens || 0),
    },
  });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => ({}));
  const parsed = UpdateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const updated = updateSystemSettings(parsed.data, {
    id: auth.user.id,
    email: auth.user.email,
  });
  return NextResponse.json({ ok: true, settings: updated });
}
