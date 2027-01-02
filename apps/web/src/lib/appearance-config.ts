export const MODES = ["light", "dark", "system"] as const;
export const ACCENTS = ["ink", "night", "pine", "lake", "wine", "plum", "coffee", "charcoal"] as const;
export const BORDERS = ["light", "normal", "bold"] as const;
export const SIZES = ["small", "normal", "large"] as const;
export const CLARITIES = ["normal", "high"] as const;

export interface Appearance {
  mode: (typeof MODES)[number];
  accent: (typeof ACCENTS)[number];
  border: (typeof BORDERS)[number];
  size: (typeof SIZES)[number];
  clarity: (typeof CLARITIES)[number];
  festive: boolean;
}

export const APPEARANCE_STORAGE_KEY = "epizota-appearance";

export const DEFAULT_APPEARANCE: Appearance = {
  mode: "dark",
  accent: "ink",
  border: "normal",
  size: "normal",
  clarity: "normal",
  festive: true,
};

/** Chạy trong <head> trước khi vẽ trang, để lựa chọn đã lưu hiện ngay, không nháy màu mặc định. */
export const APPEARANCE_INIT_SCRIPT = `try{var a=JSON.parse(localStorage.getItem("${APPEARANCE_STORAGE_KEY}"))||{},r=document.documentElement,m=a.mode||"${DEFAULT_APPEARANCE.mode}";r.classList.toggle("dark",m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches));["accent","border","size","clarity"].forEach(function(k){if(a[k])r.setAttribute("data-"+k,a[k])})}catch(e){}`;
