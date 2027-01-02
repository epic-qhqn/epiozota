import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { deleteRubric, getRubric, upsertRubric } from "@/lib/ai/rubricService";
import type { RubricCriterion, RubricTargetType } from "@/lib/ai/rubricTypes";

function isValidTargetType(v: string): v is RubricTargetType {
  return v === "exam_question" || v === "assignment";
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền truy cập ba-rem." }, { status: 403 });
  }

  const url = new URL(req.url);
  const targetType = url.searchParams.get("target_type") || "";
  const targetId = (url.searchParams.get("target_id") || "").trim();
  if (!isValidTargetType(targetType) || !targetId) {
    return NextResponse.json({ error: "Tham số target không hợp lệ." }, { status: 400 });
  }

  const rubric = getRubric(user.id, targetType, targetId);
  return NextResponse.json({ rubric });
}

export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền lưu ba-rem." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    target_type?: string;
    target_id?: string;
    max_points?: number;
    criteria?: RubricCriterion[];
    notes?: string;
  };
  const targetType = String(body.target_type || "");
  const targetId = String(body.target_id || "").trim();
  if (!isValidTargetType(targetType) || !targetId) {
    return NextResponse.json({ error: "target_type hoặc target_id không hợp lệ." }, { status: 400 });
  }

  const maxPoints = Number(body.max_points);
  const safeMax = Number.isFinite(maxPoints) && maxPoints > 0 ? maxPoints : 10;
  if (!Array.isArray(body.criteria) || body.criteria.length === 0) {
    return NextResponse.json({ error: "Cần ít nhất 1 tiêu chí trong ba-rem." }, { status: 400 });
  }

  const rubric = upsertRubric({
    ownerId: user.id,
    targetType,
    targetId,
    maxPoints: safeMax,
    criteria: body.criteria,
    notes: body.notes || "",
  });
  return NextResponse.json({ rubric });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền xóa ba-rem." }, { status: 403 });
  }

  const url = new URL(req.url);
  const targetType = url.searchParams.get("target_type") || "";
  const targetId = (url.searchParams.get("target_id") || "").trim();
  if (!isValidTargetType(targetType) || !targetId) {
    return NextResponse.json({ error: "Tham số target không hợp lệ." }, { status: 400 });
  }

  const deleted = deleteRubric(user.id, targetType, targetId);
  return NextResponse.json({ deleted });
}
