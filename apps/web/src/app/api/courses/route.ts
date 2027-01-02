import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { generateExamCode, getDb } from "@/lib/db/sqlite";

const CreateCourseSchema = z.object({
  title: z.string().trim().min(1, "Vui lòng nhập tên khóa học.").max(160),
  subject: z.string().trim().max(80).default("Tổng hợp"),
  grade_level: z.string().trim().max(60).default(""),
  description: z.string().trim().max(1000).default(""),
  classroom_ids: z.array(z.string()).default([]),
  status: z.enum(["draft", "published"]).default("published"),
});

function parseArr(raw: unknown): string[] {
  try {
    const v = JSON.parse(String(raw || "[]"));
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  const db = getDb();
  const scope = new URL(req.url).searchParams.get("scope") || "student";

  const classRows = db.prepare("SELECT id, name FROM classrooms").all() as {
    id: string;
    name: string;
  }[];
  const classNameMap = new Map(classRows.map((c) => [c.id, c.name]));

  if (scope === "mine") {
    if (!user) return NextResponse.json({ courses: [] });
    const rows = db
      .prepare(
        `SELECT c.*, u.display_name AS owner_name,
                (SELECT COUNT(*) FROM course_sections s WHERE s.course_id = c.id) AS section_count,
                (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count,
                (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id) AS enrollment_count
         FROM courses c
         LEFT JOIN users u ON u.id = c.owner_id
         WHERE c.owner_id = ?
         ORDER BY c.updated_at DESC`
      )
      .all(user.id) as Record<string, unknown>[];

    return NextResponse.json({
      courses: rows.map((r) => {
        const cIds = parseArr(r.classroom_ids_json);
        return {
          id: String(r.id),
          code: String(r.code),
          owner_id: String(r.owner_id),
          owner_name: r.owner_name ? String(r.owner_name) : "",
          title: String(r.title),
          subject: String(r.subject || "Tổng hợp"),
          grade_level: String(r.grade_level || ""),
          description: String(r.description || ""),
          classroom_ids: cIds,
          classroom_names: cIds.map((cid) => classNameMap.get(cid)).filter(Boolean),
          status: r.status === "draft" ? "draft" : "published",
          section_count: Number(r.section_count || 0),
          lesson_count: Number(r.lesson_count || 0),
          enrollment_count: Number(r.enrollment_count || 0),
          created_at: String(r.created_at),
          updated_at: String(r.updated_at),
        };
      }),
    });
  }

  // student / public scope
  const enrolledClassIds = new Set<string>();
  const enrolledCourseIds = new Set<string>();
  const archivedCourseIds = new Set<string>();
  const completedCountByCourse = new Map<string, number>();

  if (user) {
    const clsRows = db
      .prepare(
        `SELECT DISTINCT classroom_id FROM classroom_students
         WHERE user_id = ? OR (user_id IS NULL AND lower(full_name) = lower(?))`
      )
      .all(user.id, (user.display_name || "").trim()) as { classroom_id: string }[];
    for (const r of clsRows) enrolledClassIds.add(r.classroom_id);

    const enrRows = db
      .prepare("SELECT course_id FROM course_enrollments WHERE user_id = ?")
      .all(user.id) as { course_id: string }[];
    for (const r of enrRows) enrolledCourseIds.add(r.course_id);

    const archRows = db
      .prepare("SELECT item_id FROM student_archives WHERE user_id = ? AND item_type = 'course'")
      .all(user.id) as { item_id: string }[];
    for (const r of archRows) archivedCourseIds.add(r.item_id);

    const progRows = db
      .prepare(
        "SELECT course_id, COUNT(*) AS c FROM course_progress WHERE user_id = ? GROUP BY course_id"
      )
      .all(user.id) as { course_id: string; c: number }[];
    for (const r of progRows) completedCountByCourse.set(r.course_id, Number(r.c || 0));
  }

  const rawCourses = db
    .prepare(
      `SELECT c.*, u.display_name AS owner_name,
              (SELECT COUNT(*) FROM course_sections s WHERE s.course_id = c.id) AS section_count,
              (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count,
              (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id) AS enrollment_count
       FROM courses c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE c.status = 'published'
       ORDER BY c.updated_at DESC
       LIMIT 60`
    )
    .all() as Record<string, unknown>[];

  const courses = [];
  for (const r of rawCourses) {
    const cIds = parseArr(r.classroom_ids_json);
    if (cIds.length > 0 && !cIds.some((cid) => enrolledClassIds.has(cid))) continue;
    const id = String(r.id);
    const lessonCount = Number(r.lesson_count || 0);
    const completedCount = completedCountByCourse.get(id) || 0;
    const progressPct =
      lessonCount > 0 ? Math.min(100, Math.round((completedCount / lessonCount) * 100)) : 0;

    courses.push({
      id,
      code: String(r.code),
      owner_id: String(r.owner_id),
      owner_name: r.owner_name ? String(r.owner_name) : "Giáo viên",
      title: String(r.title),
      subject: String(r.subject || "Tổng hợp"),
      grade_level: String(r.grade_level || ""),
      description: String(r.description || ""),
      classroom_ids: cIds,
      classroom_names: cIds.map((cid) => classNameMap.get(cid)).filter(Boolean),
      status: "published" as const,
      section_count: Number(r.section_count || 0),
      lesson_count: lessonCount,
      enrollment_count: Number(r.enrollment_count || 0),
      completed_count: completedCount,
      progress_pct: progressPct,
      enrolled: enrolledCourseIds.has(id),
      archived: archivedCourseIds.has(id),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    });
  }

  return NextResponse.json({ courses });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền tạo khóa học." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CreateCourseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const id = crypto.randomUUID();
  let code = generateExamCode();
  for (let i = 0; i < 8; i++) {
    const exists = db.prepare("SELECT id FROM courses WHERE LOWER(code) = LOWER(?)").get(code);
    if (!exists) break;
    code = generateExamCode();
  }
  const now = new Date().toISOString();
  const d = parsed.data;

  db.prepare(
    `INSERT INTO courses (id, code, owner_id, title, subject, grade_level, description, classroom_ids_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    code,
    user.id,
    d.title,
    d.subject || "Tổng hợp",
    d.grade_level,
    d.description,
    JSON.stringify(d.classroom_ids),
    d.status,
    now,
    now
  );

  return NextResponse.json(
    {
      course: {
        id,
        code,
        owner_id: user.id,
        owner_name: user.display_name,
        title: d.title,
        subject: d.subject || "Tổng hợp",
        grade_level: d.grade_level,
        description: d.description,
        classroom_ids: d.classroom_ids,
        status: d.status,
        section_count: 0,
        lesson_count: 0,
        enrollment_count: 0,
        created_at: now,
        updated_at: now,
      },
    },
    { status: 201 }
  );
}
