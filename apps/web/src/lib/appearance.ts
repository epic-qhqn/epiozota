"use client";

import { useSyncExternalStore } from "react";
import {
  ACCENTS,
  APPEARANCE_STORAGE_KEY,
  BORDERS,
  CLARITIES,
  DEFAULT_APPEARANCE,
  MODES,
  SIZES,
  type Appearance,
} from "./appearance-config";

const DARK_QUERY = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();
let current: Appearance | null = null;

function parse(raw: string | null): Appearance {
  let saved: Partial<Record<keyof Appearance, unknown>> = {};
  try {
    saved = JSON.parse(raw || "{}") || {};
  } catch {
    // Dữ liệu hỏng: dùng mặc định.
  }
  const pick = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T =>
    allowed.find((v) => v === value) ?? fallback;
  const d = DEFAULT_APPEARANCE;
  return {
    mode: pick(MODES, saved.mode, d.mode),
    accent: pick(ACCENTS, saved.accent, d.accent),
    border: pick(BORDERS, saved.border, d.border),
    size: pick(SIZES, saved.size, d.size),
    clarity: pick(CLARITIES, saved.clarity, d.clarity),
    festive: typeof saved.festive === "boolean" ? saved.festive : d.festive,
  };
}

function getAppearance(): Appearance {
  if (!current) {
    try {
      current = parse(localStorage.getItem(APPEARANCE_STORAGE_KEY));
    } catch {
      current = DEFAULT_APPEARANCE;
    }
  }
  return current;
}

function apply(next: Appearance) {
  current = next;
  const root = document.documentElement;
  const dark = next.mode === "dark" || (next.mode === "system" && matchMedia(DARK_QUERY).matches);
  root.classList.toggle("dark", dark);
  for (const key of ["accent", "border", "size", "clarity"] as const) {
    root.setAttribute(`data-${key}`, next[key]);
  }
  listeners.forEach((notify) => notify());
}

export function updateAppearance(change: Partial<Appearance>) {
  const next = { ...getAppearance(), ...change };
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn đổi được cho lần xem này.
  }
  apply(next);
}

// Các tab khác đang mở đổi theo.
function handleStorage(e: StorageEvent) {
  if (e.key === APPEARANCE_STORAGE_KEY || e.key === null) apply(parse(e.newValue));
}

// Chế độ "Hệ thống" đổi theo máy.
function handleSystemChange() {
  apply(getAppearance());
}

function subscribe(notify: () => void) {
  if (listeners.size === 0) {
    window.addEventListener("storage", handleStorage);
    matchMedia(DARK_QUERY).addEventListener("change", handleSystemChange);
  }
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) {
      window.removeEventListener("storage", handleStorage);
      matchMedia(DARK_QUERY).removeEventListener("change", handleSystemChange);
    }
  };
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, getAppearance, () => DEFAULT_APPEARANCE);
}

/** Chế độ đang thực sự hiển thị, sau khi tính cả "Hệ thống". */
export function useIsDark(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => DEFAULT_APPEARANCE.mode === "dark"
  );
}
