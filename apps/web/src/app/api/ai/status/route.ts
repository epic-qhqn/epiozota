import { NextResponse } from "next/server";
import { getParserBaseUrl } from "@/lib/exam/exams";

export async function GET() {
  try {
    const res = await fetch(`${getParserBaseUrl()}/ai/models`, { cache: "no-store" });
    if (!res.ok) return NextResponse.json({ error: "Parser service error" }, { status: 502 });
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Parser service offline", available: [] }, { status: 502 });
  }
}
