import { NextResponse } from "next/server";
import { getSystemSettings } from "@/lib/admin/adminService";
import { getUserAiSettingsRow } from "@/lib/ai/userGeminiKey";
import { getCurrentUser } from "@/lib/auth/session";

export async function GET() {
  const user = await getCurrentUser();
  const settings = getSystemSettings();

  if (!user) {
    return NextResponse.json({
      configured: false,
      is_valid: false,
      key_hint: "",
      text_model: null,
      default_lowest_model: null,
      ai_globally_enabled: settings.ai_enabled,
    });
  }

  const row = getUserAiSettingsRow(user.id);
  const configured = Boolean(row && row.is_valid);
  const activeModel = configured ? row?.selected_model || row?.default_lowest_model || null : null;

  return NextResponse.json({
    configured,
    is_valid: Boolean(row?.is_valid),
    key_hint: row?.key_hint || "",
    text_model: activeModel,
    default_lowest_model: row?.default_lowest_model || null,
    ai_globally_enabled: settings.ai_enabled,
  });
}
