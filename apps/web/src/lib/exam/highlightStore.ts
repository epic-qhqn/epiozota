export type HighlightColor = "yellow" | "green" | "pink" | "blue";

export interface TextHighlight {
  id: string;
  scopeId: string;
  start: number;
  end: number;
  color: HighlightColor;
  note?: string;
  quote: string;
  createdAt: number;
}

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  {
    id: HighlightColor;
    label: string;
    bgClass: string;
    swatchClass: string;
    ringClass: string;
  }
> = {
  yellow: {
    id: "yellow",
    label: "Vàng",
    bgClass: "bg-amber-300/65 dark:bg-amber-400/35 text-azota-text",
    swatchClass: "bg-amber-300 dark:bg-amber-400",
    ringClass: "ring-amber-500",
  },
  green: {
    id: "green",
    label: "Xanh lá",
    bgClass: "bg-emerald-300/65 dark:bg-emerald-400/35 text-azota-text",
    swatchClass: "bg-emerald-300 dark:bg-emerald-400",
    ringClass: "ring-emerald-500",
  },
  pink: {
    id: "pink",
    label: "Hồng",
    bgClass: "bg-rose-300/65 dark:bg-rose-400/35 text-azota-text",
    swatchClass: "bg-rose-300 dark:bg-rose-400",
    ringClass: "ring-rose-500",
  },
  blue: {
    id: "blue",
    label: "Xanh dương",
    bgClass: "bg-sky-300/65 dark:bg-sky-400/35 text-azota-text",
    swatchClass: "bg-sky-300 dark:bg-sky-400",
    ringClass: "ring-sky-500",
  },
};

export const HIGHLIGHT_COLOR_LIST: HighlightColor[] = ["yellow", "green", "pink", "blue"];

const VALID_COLORS = new Set<string>(HIGHLIGHT_COLOR_LIST);

export function normalizeRange(
  start: number,
  end: number,
  maxLen: number
): { start: number; end: number } | null {
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(maxLen) || maxLen <= 0) {
    return null;
  }
  const lo = Math.max(0, Math.min(Math.floor(Math.min(start, end)), Math.floor(maxLen)));
  const hi = Math.max(0, Math.min(Math.floor(Math.max(start, end)), Math.floor(maxLen)));
  if (hi <= lo) return null;
  return { start: lo, end: hi };
}

export function addHighlight(list: TextHighlight[], next: TextHighlight): TextHighlight[] {
  if (next.end <= next.start) return list;
  const out: TextHighlight[] = [];
  for (const item of list) {
    if (item.scopeId !== next.scopeId) {
      out.push(item);
      continue;
    }
    // No overlap
    if (item.end <= next.start || item.start >= next.end) {
      out.push(item);
      continue;
    }
    // Split left remainder
    if (item.start < next.start) {
      const len = next.start - item.start;
      out.push({
        ...item,
        id: `${item.id}-l`,
        end: next.start,
        quote: item.quote.slice(0, len),
      });
    }
    // Split right remainder
    if (item.end > next.end) {
      const cut = next.end - item.start;
      out.push({
        ...item,
        id: `${item.id}-r`,
        start: next.end,
        quote: item.quote.slice(cut),
      });
    }
  }
  out.push(next);
  return out.sort((a, b) => {
    if (a.scopeId !== b.scopeId) return a.scopeId.localeCompare(b.scopeId);
    if (a.start !== b.start) return a.start - b.start;
    return a.end - b.end;
  });
}

export function updateHighlightNote(
  list: TextHighlight[],
  id: string,
  note: string
): TextHighlight[] {
  const trimmed = note.trim();
  return list.map((item) =>
    item.id === id ? { ...item, note: trimmed || undefined } : item
  );
}

export function updateHighlightColor(
  list: TextHighlight[],
  id: string,
  color: HighlightColor
): TextHighlight[] {
  if (!VALID_COLORS.has(color)) return list;
  return list.map((item) => (item.id === id ? { ...item, color } : item));
}

export function removeHighlight(list: TextHighlight[], id: string): TextHighlight[] {
  return list.filter((item) => item.id !== id);
}

export function clearScopeHighlights(list: TextHighlight[], scopeId: string): TextHighlight[] {
  return list.filter((item) => item.scopeId !== scopeId);
}

export function sliceTextWithHighlights(
  text: string,
  baseOffset: number,
  scopeHighlights?: TextHighlight[]
): Array<{ text: string; highlight?: TextHighlight }> {
  if (!text) return [];
  if (!scopeHighlights || scopeHighlights.length === 0) {
    return [{ text }];
  }
  const segStart = baseOffset;
  const segEnd = baseOffset + text.length;
  const relevant = scopeHighlights
    .filter((h) => h.end > segStart && h.start < segEnd)
    .sort((a, b) => a.start - b.start);

  if (relevant.length === 0) return [{ text }];

  const result: Array<{ text: string; highlight?: TextHighlight }> = [];
  let cursor = segStart;
  for (const hl of relevant) {
    const clampedStart = Math.max(segStart, hl.start);
    const clampedEnd = Math.min(segEnd, hl.end);
    if (clampedEnd <= cursor) continue;
    if (clampedStart > cursor) {
      result.push({ text: text.slice(cursor - segStart, clampedStart - segStart) });
    }
    const startIdx = Math.max(cursor, clampedStart) - segStart;
    const endIdx = clampedEnd - segStart;
    result.push({
      text: text.slice(startIdx, endIdx),
      highlight: hl,
    });
    cursor = clampedEnd;
  }
  if (cursor < segEnd) {
    result.push({ text: text.slice(cursor - segStart) });
  }
  return result;
}

export function sanitizeHighlights(raw: unknown): TextHighlight[] {
  if (!Array.isArray(raw)) return [];
  const out: TextHighlight[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.id !== "string" || !e.id) continue;
    if (typeof e.scopeId !== "string" || !e.scopeId) continue;
    if (typeof e.start !== "number" || !Number.isFinite(e.start)) continue;
    if (typeof e.end !== "number" || !Number.isFinite(e.end)) continue;
    if (e.end <= e.start || e.start < 0) continue;
    if (typeof e.color !== "string" || !VALID_COLORS.has(e.color)) continue;
    const item: TextHighlight = {
      id: e.id,
      scopeId: e.scopeId,
      start: Math.floor(e.start),
      end: Math.floor(e.end),
      color: e.color as HighlightColor,
      quote: typeof e.quote === "string" ? e.quote.slice(0, 300) : "",
      createdAt: typeof e.createdAt === "number" && Number.isFinite(e.createdAt) ? e.createdAt : Date.now(),
    };
    if (typeof e.note === "string" && e.note.trim()) {
      item.note = e.note.trim().slice(0, 1000);
    }
    out.push(item);
  }
  return out;
}
