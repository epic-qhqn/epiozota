import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { duplicateExamForOwner } from "@/lib/exam/duplicateExam";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền nhân bản đề thi." },
      { status: 403 }
    );
  }

  const res = duplicateExamForOwner(id, user.id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json({ exam: res.exam }, { status: 201 });
}
