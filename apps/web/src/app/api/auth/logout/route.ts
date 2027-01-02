import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { destroySession, getSessionCookieName } from "@/lib/auth/session";

export async function POST() {
  const jar = await cookies();
  const token = jar.get(getSessionCookieName())?.value;
  if (token) {
    destroySession(token);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(getSessionCookieName());
  return res;
}
