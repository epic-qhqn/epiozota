import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { computeClassGradebook } from "@/lib/classes/gradebook";
import { buildClassGradebookWorkbookBuffer } from "@/lib/export/excelExport";
import { checkRateLimit } from "@/lib/security/rateLimit";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Chỉ giáo viên mới xuất được bảng điểm lớp." }, { status: 403 });
  }
  const rl = checkRateLimit(`export:${user.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Bạn xuất file quá nhanh. Vui lòng chờ ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const gradebook = computeClassGradebook(id, user.id);
  if (!gradebook) {
    return NextResponse.json({ error: "Không tìm thấy lớp học." }, { status: 404 });
  }

  const buf = await buildClassGradebookWorkbookBuffer({
    classroom_name: gradebook.classroom.name,
    grade: gradebook.classroom.grade,
    school_year: gradebook.classroom.school_year,
    columns: gradebook.columns.map((c) => ({ key: c.key, title: c.title, kind: c.kind })),
    rows: gradebook.rows.map((r) => ({
      full_name: r.full_name,
      student_code: r.student_code,
      cells: Object.fromEntries(
        Object.entries(r.cells).map(([k, v]) => [k, { score10: v.score10, status: v.status }])
      ),
      submitted_count: r.submitted_count,
      total_items: r.total_items,
      completion_pct: r.completion_pct,
      avg10: r.avg10,
    })),
  });

  const safeSlug = gradebook.classroom.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "") || "lop";

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="bang-diem-${safeSlug}.xlsx"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
