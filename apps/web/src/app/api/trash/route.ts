import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import {
  TRASH_RETENTION_DAYS,
  emptyTrash,
  listTrashItems,
  permanentDeleteTrashItem,
  restoreTrashItem,
  type TrashItemKind,
} from "@/lib/trash/trashService";

function isValidKind(v: unknown): v is TrashItemKind {
  return v === "exam" || v === "assignment" || v === "classroom";
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Chỉ giáo viên được truy cập Thùng rác." }, { status: 403 });
  }

  const items = listTrashItems(user.id);
  return NextResponse.json({ items, retention_days: TRASH_RETENTION_DAYS });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Chỉ giáo viên được thao tác Thùng rác." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    kind?: string;
    id?: string;
  };
  const action = String(body.action || "");

  if (action === "empty") {
    const kind = isValidKind(body.kind) ? body.kind : undefined;
    const removed = emptyTrash(user.id, kind);
    return NextResponse.json({ ok: true, removed });
  }

  if (!isValidKind(body.kind) || !body.id || typeof body.id !== "string") {
    return NextResponse.json({ error: "Thiếu kind hoặc id hợp lệ." }, { status: 400 });
  }

  if (action === "restore") {
    const ok = restoreTrashItem(user.id, body.kind, body.id);
    if (!ok) return NextResponse.json({ error: "Không tìm thấy mục trong thùng rác." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  if (action === "permanent_delete") {
    const ok = permanentDeleteTrashItem(user.id, body.kind, body.id);
    if (!ok) return NextResponse.json({ error: "Không tìm thấy mục cần xóa." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
}
