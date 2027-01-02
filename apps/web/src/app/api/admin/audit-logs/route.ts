import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (!user.is_admin) {
    return NextResponse.json({ error: "Chỉ quản trị viên mới được truy cập." }, { status: 403 });
  }

  const action = (new URL(req.url).searchParams.get("action") || "").trim();
  const db = getDb();
  const rows = action
    ? db
        .prepare(
          `SELECT id, admin_email, action, target_type, target_id, target_label, details_json, created_at
           FROM admin_audit_logs
           WHERE action = ?
           ORDER BY created_at DESC
           LIMIT 100`
        )
        .all(action)
    : db
        .prepare(
          `SELECT id, admin_email, action, target_type, target_id, target_label, details_json, created_at
           FROM admin_audit_logs
           ORDER BY created_at DESC
           LIMIT 100`
        )
        .all();

  return NextResponse.json({
    logs: (rows as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      admin_email: String(r.admin_email || ""),
      action: String(r.action),
      target_type: String(r.target_type),
      target_id: String(r.target_id || ""),
      target_label: String(r.target_label || ""),
      details: (() => {
        try {
          return JSON.parse(String(r.details_json || "{}"));
        } catch {
          return {};
        }
      })(),
      created_at: String(r.created_at),
    })),
  });
}
