import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/admin/adminService";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { createBulkNotifications } from "@/lib/notifications";

const BroadcastSchema = z.object({
  title: z.string().trim().min(2, "Nhập tiêu đề thông báo.").max(180),
  body: z.string().trim().max(500).default(""),
  link: z.string().trim().max(300).default(""),
  target: z.enum(["all", "teachers", "students"]).default("all"),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (!user.is_admin) {
    return NextResponse.json({ error: "Chỉ quản trị viên mới được truy cập." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = BroadcastSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();
  let whereSql = "deleted_at IS NULL";
  if (d.target === "teachers") whereSql += " AND (can_teach = 1 OR role = 'teacher' OR is_admin = 1)";
  if (d.target === "students") whereSql += " AND can_teach = 0 AND is_admin = 0";

  const targets = db
    .prepare(`SELECT id FROM users WHERE ${whereSql}`)
    .all() as { id: string }[];
  const userIds = targets.map((t) => t.id);

  if (userIds.length > 0) {
    createBulkNotifications(userIds, {
      type: "info",
      title: d.title,
      body: d.body,
      link: d.link,
    });
  }

  logAdminAction({
    adminId: user.id,
    adminEmail: user.email,
    action: "broadcast_notification",
    targetType: "notification",
    targetId: d.target,
    targetLabel: d.title,
    details: { target: d.target, sent_count: userIds.length },
  });

  return NextResponse.json({ ok: true, sent_count: userIds.length });
}
