import { NextResponse } from "next/server";
import { getSystemSettings } from "@/lib/admin/adminService";
import { getCurrentUser } from "@/lib/auth/session";

export async function GET() {
  const user = await getCurrentUser();
  const settings = getSystemSettings();
  return NextResponse.json({
    user,
    announcement_banner: settings.announcement_banner || "",
  });
}
