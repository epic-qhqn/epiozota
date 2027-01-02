import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { consumeAudioPlay, getAudioPlayCounts } from "@/lib/exam/audioPlays";
import { isUserInAnyClassroom, loadExamByIdOrCode } from "@/lib/exam/exams";
import type { ContentSegment } from "@/lib/types";

const GUEST_COOKIE = "epiozota_guest_id";

function findAudioSegment(
  segments: ContentSegment[] | undefined,
  audioId: string
): ContentSegment | null {
  if (!segments) return null;
  for (const s of segments) {
    if (s.kind === "audio" && s.audio_id === audioId) return s;
  }
  return null;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const exam = loadExamByIdOrCode(id, false);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });

  const user = await getCurrentUser();
  const guestToken = (await cookies()).get(GUEST_COOKIE)?.value || "";
  if (!user && !guestToken) {
    return NextResponse.json({ plays: {} });
  }
  const actorKey = user ? `user:${user.id}` : `guest:${guestToken}`;
  const seed = Number(new URL(req.url).searchParams.get("seed") || "0");
  const plays = getAudioPlayCounts(exam.id, actorKey, Number.isFinite(seed) ? Math.floor(seed) : 0);
  return NextResponse.json({ plays });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const exam = loadExamByIdOrCode(id, false);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });

  const user = await getCurrentUser();
  const isOwner = Boolean(user && user.id === exam.owner_id);

  if (exam.status === "draft" && !isOwner) {
    return NextResponse.json({ error: "Đề thi chưa được xuất bản." }, { status: 403 });
  }
  if (exam.access_mode === "private" && !isOwner) {
    return NextResponse.json({ error: "Đề thi đang ở chế độ riêng tư." }, { status: 403 });
  }
  if (exam.access_mode === "auth" && !user && !isOwner) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để nghe bài thi." }, { status: 401 });
  }
  if (
    !isOwner &&
    exam.access_mode === "auth" &&
    user &&
    (exam.classroom_ids?.length || 0) > 0 &&
    !isUserInAnyClassroom(user.id, user.display_name, exam.classroom_ids!)
  ) {
    return NextResponse.json({ error: "Bạn không thuộc lớp được giao đề này." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    audio_id?: string;
    attempt_seed?: number;
  };
  const audioId = String(body.audio_id || "").trim();
  if (!audioId || !/^[a-zA-Z0-9_.-]+$/.test(audioId)) {
    return NextResponse.json({ error: "Mã audio không hợp lệ." }, { status: 400 });
  }
  const attemptSeed = Number.isFinite(Number(body.attempt_seed))
    ? Math.floor(Number(body.attempt_seed))
    : 0;

  // Determine authoritative max plays from exam content/config (never trust client cap)
  let foundSeg: ContentSegment | null = null;
  for (const g of exam.groups) {
    foundSeg = findAudioSegment(g.passage_segments, audioId);
    if (foundSeg) break;
    for (const q of g.questions) {
      foundSeg = findAudioSegment(q.stem_segments, audioId);
      if (foundSeg) break;
    }
    if (foundSeg) break;
  }

  const defaultMax =
    typeof exam.config.audio_max_plays === "number" ? exam.config.audio_max_plays : 2;
  const maxPlays = isOwner
    ? 0
    : foundSeg?.audio_max_plays !== null && foundSeg?.audio_max_plays !== undefined
    ? foundSeg.audio_max_plays
    : defaultMax;

  const cookieStore = await cookies();
  let guestToken = cookieStore.get(GUEST_COOKIE)?.value || "";
  let shouldSetGuestCookie = false;
  if (!user && !guestToken) {
    guestToken = crypto.randomUUID();
    shouldSetGuestCookie = true;
  }
  const actorKey = user ? `user:${user.id}` : `guest:${guestToken}`;

  const result = consumeAudioPlay({
    examId: exam.id,
    actorKey,
    attemptSeed,
    audioId,
    maxPlays,
  });

  const res = NextResponse.json(result, { status: result.allowed ? 200 : 429 });
  if (shouldSetGuestCookie) {
    res.cookies.set(GUEST_COOKIE, guestToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return res;
}
