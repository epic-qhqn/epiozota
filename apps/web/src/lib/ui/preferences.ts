import { z } from "zod";

export type UiThemeMode = "light" | "dark" | "system";
export type UiNavPosition = "left-rail" | "right-rail" | "left-sidebar" | "top-bar";
export type UiDensity = "compact" | "comfortable" | "spacious";
export type UiFontSize = "sm" | "md" | "lg" | "xl";
export type UiBorderStrength = "soft" | "md" | "strong";
export type UiContrast = "normal" | "high";
export type UiContentWidth = "boxed" | "full";

export interface AzotaPalette {
  id: string;
  label: string;
  hex: string;
  accentLight: string;
  railLight: string;
  railDark: string;
  notchLight: string;
  notchDark: string;
}

export const AZOTA_PALETTES: readonly AzotaPalette[] = [
  {
    id: "blue-ink",
    label: "Mực xanh",
    hex: "#2563eb",
    accentLight: "#1d4ed8",
    railLight: "#16306e",
    railDark: "#0e1b3d",
    notchLight: "#1d4ed8",
    notchDark: "#93c5fd",
  },
  {
    id: "night-sea",
    label: "Biển đêm",
    hex: "#0284c7",
    accentLight: "#0369a1",
    railLight: "#0c2d48",
    railDark: "#071a2b",
    notchLight: "#0369a1",
    notchDark: "#7dd3fc",
  },
  {
    id: "pine-forest",
    label: "Rừng thông",
    hex: "#16a34a",
    accentLight: "#15803d",
    railLight: "#143d26",
    railDark: "#0b2416",
    notchLight: "#15803d",
    notchDark: "#86efac",
  },
  {
    id: "autumn-lake",
    label: "Hồ thu",
    hex: "#0d9488",
    accentLight: "#0f766e",
    railLight: "#13424a",
    railDark: "#0b252a",
    notchLight: "#0f766e",
    notchDark: "#5eead4",
  },
  {
    id: "wine-red",
    label: "Rượu vang",
    hex: "#e11d48",
    accentLight: "#be123c",
    railLight: "#501624",
    railDark: "#2d0d16",
    notchLight: "#be123c",
    notchDark: "#fda4af",
  },
  {
    id: "deep-plum",
    label: "Mận chín",
    hex: "#7c3aed",
    accentLight: "#6d28d9",
    railLight: "#2d1444",
    railDark: "#14101e",
    notchLight: "#5b21b6",
    notchDark: "#c4b5fd",
  },
  {
    id: "coffee",
    label: "Cà phê",
    hex: "#b45309",
    accentLight: "#92400e",
    railLight: "#3f2414",
    railDark: "#24140b",
    notchLight: "#92400e",
    notchDark: "#fcd34d",
  },
  {
    id: "graphite",
    label: "Than chì",
    hex: "#475569",
    accentLight: "#334155",
    railLight: "#1f2633",
    railDark: "#141922",
    notchLight: "#334155",
    notchDark: "#cbd5e1",
  },
] as const;

const VALID_ACCENTS = new Set(AZOTA_PALETTES.map((p) => p.hex.toLowerCase()));

export const UiPreferencesSchema = z.object({
  theme: z.enum(["light", "dark", "system"]).default("dark"),
  accent: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#7c3aed"),
  navPosition: z
    .enum(["left-rail", "right-rail", "left-sidebar", "top-bar"])
    .default("left-rail"),
  sidebarCollapsed: z.boolean().default(false),
  density: z.enum(["compact", "comfortable", "spacious"]).default("comfortable"),
  fontSize: z.enum(["sm", "md", "lg", "xl"]).default("md"),
  border: z.enum(["soft", "md", "strong"]).default("md"),
  contrast: z.enum(["normal", "high"]).default("normal"),
  width: z.enum(["boxed", "full"]).default("boxed"),
  festive: z.boolean().default(false),
});

export type UiPreferences = z.infer<typeof UiPreferencesSchema>;

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  theme: "dark",
  accent: "#7c3aed",
  navPosition: "left-rail",
  sidebarCollapsed: false,
  density: "comfortable",
  fontSize: "md",
  border: "md",
  contrast: "normal",
  width: "boxed",
  festive: false,
};

export const UI_PREFS_STORAGE_KEY = "epio_ui_prefs_v2";

export function normalizeUiPreferences(input: unknown): UiPreferences {
  const src =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};

  const theme: UiThemeMode =
    src.theme === "light" || src.theme === "dark" || src.theme === "system"
      ? src.theme
      : DEFAULT_UI_PREFERENCES.theme;

  const rawAccent = typeof src.accent === "string" ? src.accent.trim().toLowerCase() : "";
  const accent = VALID_ACCENTS.has(rawAccent) ? rawAccent : DEFAULT_UI_PREFERENCES.accent;

  const navPosition: UiNavPosition =
    src.navPosition === "left-rail" ||
    src.navPosition === "right-rail" ||
    src.navPosition === "left-sidebar" ||
    src.navPosition === "top-bar"
      ? src.navPosition
      : DEFAULT_UI_PREFERENCES.navPosition;

  const sidebarCollapsed =
    typeof src.sidebarCollapsed === "boolean"
      ? src.sidebarCollapsed
      : DEFAULT_UI_PREFERENCES.sidebarCollapsed;

  const density: UiDensity =
    src.density === "compact" || src.density === "comfortable" || src.density === "spacious"
      ? src.density
      : DEFAULT_UI_PREFERENCES.density;

  const fontSize: UiFontSize =
    src.fontSize === "sm" || src.fontSize === "md" || src.fontSize === "lg" || src.fontSize === "xl"
      ? src.fontSize
      : DEFAULT_UI_PREFERENCES.fontSize;

  const border: UiBorderStrength =
    src.border === "soft" || src.border === "md" || src.border === "strong"
      ? src.border
      : DEFAULT_UI_PREFERENCES.border;

  const contrast: UiContrast =
    src.contrast === "normal" || src.contrast === "high"
      ? src.contrast
      : DEFAULT_UI_PREFERENCES.contrast;

  const width: UiContentWidth =
    src.width === "boxed" || src.width === "full" ? src.width : DEFAULT_UI_PREFERENCES.width;

  const festive =
    typeof src.festive === "boolean" ? src.festive : DEFAULT_UI_PREFERENCES.festive;

  return {
    theme,
    accent,
    navPosition,
    sidebarCollapsed,
    density,
    fontSize,
    border,
    contrast,
    width,
    festive,
  };
}

export function findPalette(hex: string): AzotaPalette {
  const lower = (hex || "").toLowerCase();
  return (
    AZOTA_PALETTES.find((p) => p.hex.toLowerCase() === lower) ||
    AZOTA_PALETTES.find((p) => p.id === "deep-plum") ||
    AZOTA_PALETTES[0]
  );
}

export function hexToRgbTuple(hex: string, darken = 0): string {
  const clean = (hex || "").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "124 58 237";
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const r = clamp(parseInt(clean.slice(0, 2), 16) * (1 - darken));
  const g = clamp(parseInt(clean.slice(2, 4), 16) * (1 - darken));
  const b = clamp(parseInt(clean.slice(4, 6), 16) * (1 - darken));
  return `${r} ${g} ${b}`;
}

export function resolveThemeMode(mode: UiThemeMode, prefersLight: boolean): "light" | "dark" {
  if (mode === "system") return prefersLight ? "light" : "dark";
  return mode;
}

export function applyUiPreferencesToDom(prefs: UiPreferences): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
  const resolved = resolveThemeMode(prefs.theme, prefersLight);
  const el = document.documentElement;
  el.dataset.theme = resolved;
  el.dataset.uiDensity = prefs.density;
  el.dataset.uiFont = prefs.fontSize;
  el.dataset.uiScale = prefs.fontSize === "lg" || prefs.fontSize === "xl" ? "lg" : "md";
  el.dataset.uiBorder = prefs.border;
  el.dataset.uiContrast = prefs.contrast;
  el.dataset.uiWidth = prefs.width;
  el.dataset.uiNav = prefs.navPosition;

  const pal = findPalette(prefs.accent);
  const activeHex = resolved === "light" ? pal.accentLight : pal.hex;
  const railHex = resolved === "light" ? pal.railLight : pal.railDark;
  const notchText = resolved === "light" ? pal.notchLight : pal.notchDark;

  el.style.setProperty("--epio-accent", activeHex);
  el.style.setProperty("--az-purple", hexToRgbTuple(activeHex, 0));
  el.style.setProperty("--az-purple-hover", hexToRgbTuple(activeHex, 0.16));
  el.style.setProperty("--az-rail", hexToRgbTuple(railHex, 0));
  el.style.setProperty("--az-notch-active-text", notchText);
  el.dataset.accentCustom = pal.hex.toLowerCase() === "#7c3aed" ? "0" : "1";
}

export function readLocalUiPreferences(): UiPreferences {
  if (typeof window === "undefined") return { ...DEFAULT_UI_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (raw) {
      return normalizeUiPreferences(JSON.parse(raw));
    }
    const legacyScale = window.localStorage.getItem("epio_ui_scale");
    return normalizeUiPreferences({
      theme: window.localStorage.getItem("epio_ui_theme") || "dark",
      accent: window.localStorage.getItem("epio_ui_accent") || "#7c3aed",
      fontSize: legacyScale === "lg" ? "lg" : "md",
      border: window.localStorage.getItem("epio_ui_border") || "md",
      contrast: window.localStorage.getItem("epio_ui_contrast") || "normal",
      width: window.localStorage.getItem("epio_ui_width") || "boxed",
      festive: window.localStorage.getItem("epio_ui_festive") === "1",
    });
  } catch {
    return { ...DEFAULT_UI_PREFERENCES };
  }
}

export function writeLocalUiPreferences(prefs: UiPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    window.localStorage.setItem("epio_ui_theme", prefs.theme);
    window.localStorage.setItem("epio_ui_accent", prefs.accent);
    window.localStorage.setItem("epio_ui_festive", prefs.festive ? "1" : "0");
  } catch {
    // Ignore storage quota errors
  }
}

// Inline boot script executed in <head> before React hydration to prevent Light/Dark FOUC.
export const UI_PREFS_BOOT_SCRIPT = `(function(){try{var p={theme:"dark",accent:"#7c3aed",navPosition:"left-rail",density:"comfortable",fontSize:"md",border:"md",contrast:"normal",width:"boxed"};var r=localStorage.getItem("epio_ui_prefs_v2");if(r){var d=JSON.parse(r);if(d&&typeof d==="object"){for(var k in d){p[k]=d[k];}}}else{var lt=localStorage.getItem("epio_ui_theme");if(lt)p.theme=lt;var la=localStorage.getItem("epio_ui_accent");if(la)p.accent=la;if(localStorage.getItem("epio_ui_scale")==="lg")p.fontSize="lg";var lb=localStorage.getItem("epio_ui_border");if(lb)p.border=lb;var lc=localStorage.getItem("epio_ui_contrast");if(lc)p.contrast=lc;var lw=localStorage.getItem("epio_ui_width");if(lw)p.width=lw;}var m=p.theme==="system"?(window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):(p.theme==="light"?"light":"dark");var e=document.documentElement;e.dataset.theme=m;e.dataset.uiDensity=p.density||"comfortable";e.dataset.uiFont=p.fontSize||"md";e.dataset.uiBorder=p.border||"md";e.dataset.uiContrast=p.contrast||"normal";e.dataset.uiWidth=p.width||"boxed";e.dataset.uiNav=p.navPosition||"left-rail";var map={"#2563eb":["29 78 216","37 99 235","22 48 110","14 27 61","#1d4ed8","#93c5fd"],"#0284c7":["3 105 161","2 132 199","12 45 72","7 26 43","#0369a1","#7dd3fc"],"#16a34a":["21 128 61","22 163 74","20 61 38","11 36 22","#15803d","#86efac"],"#0d9488":["15 118 110","13 148 136","19 66 74","11 37 42","#0f766e","#5eead4"],"#e11d48":["190 18 60","225 29 72","80 22 36","45 13 22","#be123c","#fda4af"],"#7c3aed":["109 40 217","124 58 237","45 20 68","20 16 30","#5b21b6","#c4b5fd"],"#b45309":["146 64 14","180 83 9","63 36 20","36 20 11","#92400e","#fcd34d"],"#475569":["51 65 85","71 85 105","31 38 51","20 25 34","#334155","#cbd5e1"]};var a=(p.accent||"#7c3aed").toLowerCase();var x=map[a]||map["#7c3aed"];e.style.setProperty("--az-purple",m==="light"?x[0]:x[1]);e.style.setProperty("--az-rail",m==="light"?x[2]:x[3]);e.style.setProperty("--az-notch-active-text",m==="light"?x[4]:x[5]);e.dataset.accentCustom=a==="#7c3aed"?"0":"1";}catch(_){}})();`;
