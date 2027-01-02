import { NextResponse } from "next/server";
import { getSystemSettings } from "@/lib/admin/adminService";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { normalizeUiPreferences } from "@/lib/ui/preferences";

export async function GET() {
  const user = await getCurrentUser();
  const settings = getSystemSettings();
  let uiPreferences = null;

  if (user) {
    const row = getDb()
      .prepare("SELECT ui_preferences_json FROM users WHERE id = ?")
      .get(user.id) as { ui_preferences_json?: string | null } | undefined;
    if (row?.ui_preferences_json) {
      try {
        uiPreferences = normalizeUiPreferences(JSON.parse(row.ui_preferences_json));
      } catch {
        uiPreferences = null;
      }
    }
  }

  return NextResponse.json({
    user,
    ui_preferences: uiPreferences,
    announcement_banner: settings.announcement_banner || "",
  });
}
