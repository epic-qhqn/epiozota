import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { loadExamByIdOrCode } from "@/lib/exam/exams";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const exam = loadExamByIdOrCode(id, false);
  if (!exam) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const url = new URL(req.url);
  const shareUrl = `${url.origin}/exam/${exam.code}`;
  const svg = await QRCode.toString(shareUrl, {
    type: "svg",
    margin: 1,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
