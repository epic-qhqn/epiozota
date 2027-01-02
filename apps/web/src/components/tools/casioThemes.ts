export type CalcModelId = "580vnx" | "799vn" | "880plus" | "880" | "570vn";

export interface CalcModelInfo {
  id: CalcModelId;
  shortLabel: string;
  brandName: string;
  fullName: string;
  stamp: string;
  stampPlacement: "top" | "bottom";
  stampColor?: string;
  hot?: boolean;
}

export const CALC_MODELS: CalcModelInfo[] = [
  {
    id: "580vnx",
    shortLabel: "580VNX",
    brandName: "EPIOZOTA",
    fullName: "fx-580VN X",
    stamp: "CLASSWIZ",
    stampPlacement: "top",
    stampColor: "#f472b6",
    hot: true,
  },
  {
    id: "799vn",
    shortLabel: "799VN",
    brandName: "FLEXIO",
    fullName: "Fx799VN",
    stamp: "SCIENTIFIC CALCULATOR",
    stampPlacement: "top",
    stampColor: "#e2e8f0",
  },
  {
    id: "880plus",
    shortLabel: "880 PLUS",
    brandName: "EPIOZOTA",
    fullName: "fx-880BTG PLUS",
    stamp: "CLASSWIZ",
    stampPlacement: "bottom",
    stampColor: "#cbd5e1",
  },
  {
    id: "880",
    shortLabel: "880",
    brandName: "EPIOZOTA",
    fullName: "fx-880BTG",
    stamp: "CLASSWIZ",
    stampPlacement: "bottom",
    stampColor: "#475569",
  },
  {
    id: "570vn",
    shortLabel: "570VN",
    brandName: "EPIOZOTA",
    fullName: "fx-570VN PLUS",
    stamp: "NATURAL-V.P.A.M.",
    stampPlacement: "top",
    stampColor: "#e2e8f0",
  },
];

export interface CalcSkinTheme {
  id: string;
  label: string;
  swatch: string;
  bodyBg: string;
  bodyBorder: string;
  bezelBg: string;
  textColor: string;
  subTextColor: string;
  lcdBg: string;
  lcdBorder: string;
  lcdText: string;
  sciKeyBg: string;
  sciKeyText: string;
  sciKeyBorder: string;
  numKeyBg: string;
  numKeyText: string;
  numKeyBorder: string;
  shiftLabel: string;
  alphaLabel: string;
  baseLabel: string;
  delBg: string;
  delText: string;
  acBg: string;
  acText: string;
  shiftBtnBg: string;
  shiftBtnText: string;
  hasWhiteRim?: boolean;
}

export const CALC_SKIN_THEMES: CalcSkinTheme[] = [
  {
    id: "original",
    label: "Nguyên bản (Thật)",
    swatch: "conic-gradient(from 0deg, #181a1f 0deg 120deg, #e5e7eb 120deg 240deg, #3b82f6 240deg 360deg)",
    bodyBg: "linear-gradient(175deg, #2d3037 0%, #16181d 100%)",
    bodyBorder: "#3e434e",
    bezelBg: "#0d0f13",
    textColor: "#f8fafc",
    subTextColor: "#cbd5e1",
    lcdBg: "#d4ddcd",
    lcdBorder: "#0d1115",
    lcdText: "#0f172a",
    sciKeyBg: "linear-gradient(180deg, #31343d 0%, #1b1d23 100%)",
    sciKeyText: "#f8fafc",
    sciKeyBorder: "rgba(255,255,255,0.14)",
    numKeyBg: "linear-gradient(180deg, #ffffff 0%, #dce3ec 100%)",
    numKeyText: "#0f172a",
    numKeyBorder: "rgba(255,255,255,0.85)",
    shiftLabel: "#facc15",
    alphaLabel: "#fb7185",
    baseLabel: "#60a5fa",
    delBg: "linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%)",
    delText: "#ffffff",
    acBg: "linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%)",
    acText: "#ffffff",
    shiftBtnBg: "linear-gradient(180deg, #c4b5fd 0%, #7c3aed 100%)",
    shiftBtnText: "#ffffff",
  },
  {
    id: "pink",
    label: "Hồng phấn",
    swatch: "linear-gradient(135deg, #f9d5df 0%, #e59ab2 100%)",
    bodyBg: "linear-gradient(175deg, #f5d3dc 0%, #e3a7b8 100%)",
    bodyBorder: "#d992a7",
    bezelBg: "#cf8da2",
    textColor: "#3b1726",
    subTextColor: "#6e2e47",
    lcdBg: "#dce4d6",
    lcdBorder: "#b8788d",
    lcdText: "#1f2937",
    sciKeyBg: "linear-gradient(180deg, #f7dbe3 0%, #e4a9ba 100%)",
    sciKeyText: "#4a192c",
    sciKeyBorder: "rgba(255,255,255,0.65)",
    numKeyBg: "linear-gradient(180deg, #cf7a95 0%, #b45d7b 100%)",
    numKeyText: "#ffffff",
    numKeyBorder: "rgba(255,255,255,0.4)",
    shiftLabel: "#9a3412",
    alphaLabel: "#be123c",
    baseLabel: "#1d4ed8",
    delBg: "linear-gradient(180deg, #fef3c7 0%, #fde68a 100%)",
    delText: "#4a192c",
    acBg: "linear-gradient(180deg, #fef9c3 0%, #fde68a 100%)",
    acText: "#4a192c",
    shiftBtnBg: "linear-gradient(180deg, #c4b5fd 0%, #8b5cf6 100%)",
    shiftBtnText: "#ffffff",
  },
  {
    id: "blue",
    label: "Xanh biển pastel",
    swatch: "linear-gradient(135deg, #d6e4f7 0%, #6d9cd4 100%)",
    bodyBg: "linear-gradient(175deg, #c5d9f2 0%, #8eb0dc 100%)",
    bodyBorder: "#6d94c7",
    bezelBg: "#7fa0cc",
    textColor: "#14243f",
    subTextColor: "#2d4a77",
    lcdBg: "#dce4dc",
    lcdBorder: "#6b88b2",
    lcdText: "#0f172a",
    sciKeyBg: "linear-gradient(180deg, #eef4fc 0%, #ceddf2 100%)",
    sciKeyText: "#172554",
    sciKeyBorder: "rgba(255,255,255,0.8)",
    numKeyBg: "linear-gradient(180deg, #82a0cd 0%, #5c7eb2 100%)",
    numKeyText: "#ffffff",
    numKeyBorder: "rgba(255,255,255,0.45)",
    shiftLabel: "#92400e",
    alphaLabel: "#be123c",
    baseLabel: "#1d4ed8",
    delBg: "linear-gradient(180deg, #fef3c7 0%, #fde047 100%)",
    delText: "#1e293b",
    acBg: "linear-gradient(180deg, #fef9c3 0%, #fde047 100%)",
    acText: "#1e293b",
    shiftBtnBg: "linear-gradient(180deg, #fde047 0%, #eab308 100%)",
    shiftBtnText: "#1e293b",
  },
  {
    id: "white",
    label: "Trắng ngọc trai",
    swatch: "linear-gradient(135deg, #ffffff 0%, #cbd5e1 100%)",
    bodyBg: "linear-gradient(175deg, #f8fafc 0%, #dde3ec 100%)",
    bodyBorder: "#cbd5e1",
    bezelBg: "#cbd5e1",
    textColor: "#0f172a",
    subTextColor: "#475569",
    lcdBg: "#dce5d5",
    lcdBorder: "#94a3b8",
    lcdText: "#0f172a",
    sciKeyBg: "linear-gradient(180deg, #ffffff 0%, #e2e8f0 100%)",
    sciKeyText: "#0f172a",
    sciKeyBorder: "rgba(15,23,42,0.16)",
    numKeyBg: "linear-gradient(180deg, #ffffff 0%, #eef2f6 100%)",
    numKeyText: "#0f172a",
    numKeyBorder: "rgba(15,23,42,0.22)",
    shiftLabel: "#b45309",
    alphaLabel: "#be123c",
    baseLabel: "#1d4ed8",
    delBg: "linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%)",
    delText: "#ffffff",
    acBg: "linear-gradient(180deg, #f59e0b 0%, #d97706 100%)",
    acText: "#ffffff",
    shiftBtnBg: "linear-gradient(180deg, #fde68a 0%, #f59e0b 100%)",
    shiftBtnText: "#1e293b",
  },
  {
    id: "forest",
    label: "Xanh lá đậm",
    swatch: "linear-gradient(135deg, #2d6a4f 0%, #1b4332 100%)",
    bodyBg: "linear-gradient(175deg, #235340 0%, #143326 100%)",
    bodyBorder: "#2d6a4f",
    bezelBg: "#0d2219",
    textColor: "#ecfdf5",
    subTextColor: "#a7f3d0",
    lcdBg: "#dce5d5",
    lcdBorder: "#0b1d15",
    lcdText: "#0f172a",
    sciKeyBg: "linear-gradient(180deg, #2f624e 0%, #1c3f31 100%)",
    sciKeyText: "#ecfdf5",
    sciKeyBorder: "rgba(255,255,255,0.16)",
    numKeyBg: "linear-gradient(180deg, #f8fafc 0%, #d7e4de 100%)",
    numKeyText: "#0f172a",
    numKeyBorder: "rgba(255,255,255,0.75)",
    shiftLabel: "#fde047",
    alphaLabel: "#fda4af",
    baseLabel: "#7dd3fc",
    delBg: "linear-gradient(180deg, #f59e0b 0%, #b45309 100%)",
    delText: "#ffffff",
    acBg: "linear-gradient(180deg, #ef4444 0%, #b91c1c 100%)",
    acText: "#ffffff",
    shiftBtnBg: "linear-gradient(180deg, #fde047 0%, #ca8a04 100%)",
    shiftBtnText: "#0f172a",
  },
  {
    id: "plum",
    label: "Tím mận",
    swatch: "linear-gradient(135deg, #7e22ce 0%, #3b0764 100%)",
    bodyBg: "linear-gradient(175deg, #4c1d6b 0%, #260d3d 100%)",
    bodyBorder: "#6b21a8",
    bezelBg: "#1b082b",
    textColor: "#f5f3ff",
    subTextColor: "#ddd6fe",
    lcdBg: "#dce5d5",
    lcdBorder: "#140621",
    lcdText: "#0f172a",
    sciKeyBg: "linear-gradient(180deg, #5e2682 0%, #391552 100%)",
    sciKeyText: "#f5f3ff",
    sciKeyBorder: "rgba(255,255,255,0.16)",
    numKeyBg: "linear-gradient(180deg, #ffffff 0%, #e9e0f5 100%)",
    numKeyText: "#1e1b4b",
    numKeyBorder: "rgba(255,255,255,0.75)",
    shiftLabel: "#fde047",
    alphaLabel: "#fda4af",
    baseLabel: "#7dd3fc",
    delBg: "linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%)",
    delText: "#ffffff",
    acBg: "linear-gradient(180deg, #ec4899 0%, #be185d 100%)",
    acText: "#ffffff",
    shiftBtnBg: "linear-gradient(180deg, #c4b5fd 0%, #7c3aed 100%)",
    shiftBtnText: "#ffffff",
  },
];

/**
 * Returns the authentic physical factory theme for a given calculator model
 * when `themeId === "original"`, otherwise returns the chosen custom skin.
 */
export function resolveSkinTheme(model: CalcModelId, themeId: string): CalcSkinTheme {
  const custom = CALC_SKIN_THEMES.find((t) => t.id === themeId);
  if (custom && custom.id !== "original") {
    return {
      ...custom,
      hasWhiteRim: model === "580vnx" && custom.id === "white",
    };
  }

  const base = CALC_SKIN_THEMES[0];

  switch (model) {
    case "580vnx":
      return {
        ...base,
        hasWhiteRim: true,
      };
    case "799vn":
      return {
        ...base,
        bodyBg: "linear-gradient(175deg, #3a404a 0%, #20242c 100%)",
        bodyBorder: "#4b5563",
        bezelBg: "#111318",
        sciKeyBg: "linear-gradient(180deg, #4f5765 0%, #313742 100%)",
        numKeyBg: "linear-gradient(180deg, #2b2f38 0%, #14171c 100%)",
        numKeyText: "#ffffff",
        numKeyBorder: "rgba(255,255,255,0.22)",
        delBg: "linear-gradient(180deg, #ef4444 0%, #b91c1c 100%)",
        delText: "#ffffff",
        acBg: "linear-gradient(180deg, #ef4444 0%, #b91c1c 100%)",
        acText: "#ffffff",
      };
    case "880plus":
      return {
        ...base,
        bodyBg: "linear-gradient(175deg, #24262b 0%, #121417 100%)",
        bodyBorder: "#343841",
        bezelBg: "#0a0b0d",
        sciKeyBg: "linear-gradient(180deg, #353840 0%, #1c1e23 100%)",
        sciKeyText: "#f8fafc",
        numKeyBg: "linear-gradient(180deg, #444852 0%, #262930 100%)",
        numKeyText: "#ffffff",
        numKeyBorder: "rgba(255,255,255,0.2)",
        delBg: "linear-gradient(180deg, #444852 0%, #262930 100%)",
        delText: "#ffffff",
        acBg: "linear-gradient(180deg, #444852 0%, #262930 100%)",
        acText: "#ffffff",
        shiftBtnBg: "linear-gradient(180deg, #f3e0b5 0%, #b59254 100%)",
        shiftBtnText: "#1f1608",
        shiftLabel: "#f3d58d",
      };
    case "880":
      return {
        ...base,
        bodyBg: "linear-gradient(175deg, #e5e7eb 0%, #cbd5e1 100%)",
        bodyBorder: "#94a3b8",
        bezelBg: "#b5c0cf",
        textColor: "#1e293b",
        subTextColor: "#334155",
        lcdBg: "#d8e1d2",
        lcdBorder: "#7a8697",
        sciKeyBg: "linear-gradient(180deg, #ffffff 0%, #e5e7eb 100%)",
        sciKeyText: "#0f172a",
        sciKeyBorder: "rgba(15,23,42,0.18)",
        numKeyBg: "linear-gradient(180deg, #ffffff 0%, #eceff4 100%)",
        numKeyText: "#0f172a",
        numKeyBorder: "rgba(15,23,42,0.2)",
        delBg: "linear-gradient(180deg, #ffffff 0%, #e5e7eb 100%)",
        delText: "#0f172a",
        acBg: "linear-gradient(180deg, #ffffff 0%, #e5e7eb 100%)",
        acText: "#0f172a",
        shiftBtnBg: "linear-gradient(180deg, #c4b5fd 0%, #8b5cf6 100%)",
        shiftBtnText: "#ffffff",
        shiftLabel: "#7e22ce",
        alphaLabel: "#be123c",
        baseLabel: "#1d4ed8",
      };
    case "570vn":
      return {
        ...base,
        bodyBg: "linear-gradient(175deg, #2b2e35 0%, #17191e 100%)",
        bodyBorder: "#3f444f",
        bezelBg: "#0d0f13",
        sciKeyBg: "linear-gradient(180deg, #3c404a 0%, #24272e 100%)",
        sciKeyText: "#f8fafc",
        numKeyBg: "linear-gradient(180deg, #525763 0%, #373b44 100%)",
        numKeyText: "#f8fafc",
        numKeyBorder: "rgba(255,255,255,0.25)",
        delBg: "linear-gradient(180deg, #a3e635 0%, #65a30d 100%)",
        delText: "#1a2e05",
        acBg: "linear-gradient(180deg, #a3e635 0%, #65a30d 100%)",
        acText: "#1a2e05",
      };
  }
}

export function normalizeModelId(raw: string | null): CalcModelId {
  if (raw === "880btg") return "880";
  if (CALC_MODELS.some((m) => m.id === raw)) return raw as CalcModelId;
  return "580vnx";
}
