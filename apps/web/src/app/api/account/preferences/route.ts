import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import {
  DEFAULT_UI_PREFERENCES,
  UiPreferencesSchema,
  normalizeUiPreferences,
} from "@/lib/ui/preferences";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const row = getDb()
    .prepare("SELECT ui_preferences_json FROM users WHERE id = ?")
    .get(user.id) as { ui_preferences_json?: string | null } | undefined;

  let parsed: unknown = null;
  if (row?.ui_preferences_json) {
    try {
      parsed = JSON.parse(row.ui_preferences_json);
    } catch {
      parsed = null;
    }
  }
  return NextResponse.json({
    preferences: parsed ? normalizeUiPreferences(parsed) : { ...DEFAULT_UI_PREFERENCES },
  });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const partialParsed = UiPreferencesSchema.partial().safeParse(body);
  if (!partialParsed.success) {
    return NextResponse.json(
      { error: partialParsed.error.issues[0]?.message || "Cài đặt giao diện không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const existingRow = db
    .prepare("SELECT ui_preferences_json FROM users WHERE id = ?")
    .get(user.id) as { ui_preferences_json?: string | null } | undefined;

  let existing: Record<string, unknown> = {};
  if (existingRow?.ui_preferences_json) {
    try {
      const p = JSON.parse(existingRow.ui_preferences_json);
      if (p && typeof p === "object" && !Array.isArray(p)) {
        existing = p as Record<string, unknown>;
      }
    } catch {
      existing = {};
    }
  }

  const merged = normalizeUiPreferences({ ...existing, ...partialParsed.data });
  db.prepare("UPDATE users SET ui_preferences_json = ? WHERE id = ?").run(
    JSON.stringify(merged),
    user.id
  );
  return NextResponse.json({ preferences: merged });
}
