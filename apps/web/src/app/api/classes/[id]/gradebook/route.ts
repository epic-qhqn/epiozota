import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { computeClassGradebook } from "@/lib/classes/gradebook";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Chỉ giáo viên mới xem được bảng điểm lớp." }, { status: 403 });
  }

  const gradebook = computeClassGradebook(id, user.id);
  if (!gradebook) {
    return NextResponse.json({ error: "Không tìm thấy lớp học." }, { status: 404 });
  }
  return NextResponse.json(gradebook);
}
