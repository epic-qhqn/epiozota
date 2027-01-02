import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getExamActivityLogs } from "@/lib/exam/activityLog";
import { loadExamByIdOrCode } from "@/lib/exam/exams";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const exam = loadExamByIdOrCode(id, false);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  if (exam.owner_id !== user.id) {
    return NextResponse.json({ error: "Không có quyền xem nhật ký." }, { status: 403 });
  }

  return NextResponse.json({ logs: getExamActivityLogs(exam.id, 100) });
}
