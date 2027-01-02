import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { searchWorkspaceForUser } from "@/lib/search";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  const results = searchWorkspaceForUser(user, q);
  return NextResponse.json(results);
}
