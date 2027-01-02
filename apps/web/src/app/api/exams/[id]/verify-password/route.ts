import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/auth/session";
import { getExamPasswordHash } from "@/lib/exam/exams";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const hash = getExamPasswordHash(id);
  if (!hash) {
    return NextResponse.json({ ok: true });
  }
  const body = (await req.json().catch(() => ({}))) as { password?: string };
  const ok = await verifyPassword(body.password || "", hash);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "Mật khẩu đề thi không đúng." }, { status: 403 });
  }
  return NextResponse.json({ ok: true });
}
