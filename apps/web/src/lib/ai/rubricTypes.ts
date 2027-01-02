export type RubricTargetType = "exam_question" | "assignment";
export type DraftTargetType = "exam_attempt_question" | "assignment_submission";
export type RubricGradeStatus = "met" | "partial" | "missing";

export interface RubricCriterion {
  id: string;
  label: string;
  description: string;
  points: number;
  keywords: string[];
}

export interface RubricRecord {
  id: string;
  owner_id: string;
  target_type: RubricTargetType;
  target_id: string;
  max_points: number;
  criteria: RubricCriterion[];
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface AiRubricItemResult {
  criterion_id: string;
  label: string;
  status: RubricGradeStatus;
  max_points: number;
  earned: number;
  reason: string;
}

export interface AiGradingDraft {
  id: string;
  owner_id: string;
  target_type: DraftTargetType;
  target_id: string;
  rubric_id: string | null;
  model: string;
  suggested_score: number;
  max_points: number;
  items: AiRubricItemResult[];
  overall_comment: string;
  transcribed_text: string;
  status: "pending" | "accepted" | "dismissed";
  created_at: string;
  updated_at: string;
}

export interface VisionModelPickResult {
  ok: boolean;
  model?: string;
  switched?: boolean;
  error?: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function normalizeCriteria(raw: unknown, maxPoints: number): RubricCriterion[] {
  if (!Array.isArray(raw)) return [];
  const cap = Number.isFinite(maxPoints) && maxPoints > 0 ? maxPoints : 10;
  const out: RubricCriterion[] = [];

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const label = String(e.label || "").trim().slice(0, 140);
    if (!label) continue;
    const description = String(e.description || "").trim().slice(0, 600);
    const rawPts = Number(e.points);
    const points = Number.isFinite(rawPts) && rawPts >= 0 ? round2(Math.min(cap, rawPts)) : 0;
    const id = String(e.id || "").trim() || `c_${i + 1}`;

    let keywords: string[] = [];
    if (Array.isArray(e.keywords)) {
      keywords = e.keywords
        .map((k) => String(k || "").trim())
        .filter(Boolean)
        .slice(0, 12);
    } else if (typeof e.keywords === "string") {
      keywords = e.keywords
        .split(/[,;\n]/)
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 12);
    }

    out.push({ id, label, description, points, keywords });
  }
  return out;
}

export function computeRubricScoreFromItems(
  items: AiRubricItemResult[],
  maxPoints: number
): number {
  const cap = Number.isFinite(maxPoints) && maxPoints > 0 ? maxPoints : 10;
  let sum = 0;
  for (const it of items) {
    const earned = Number.isFinite(it.earned) ? Math.max(0, Math.min(it.max_points, it.earned)) : 0;
    sum += earned;
  }
  return round2(Math.max(0, Math.min(cap, sum)));
}

export function reconcileAiItemsWithRubric(
  rawItems: unknown,
  criteria: RubricCriterion[],
  maxPoints: number
): { items: AiRubricItemResult[]; suggested_score: number } {
  const rawArr = Array.isArray(rawItems) ? (rawItems as Record<string, unknown>[]) : [];
  const byId = new Map<string, Record<string, unknown>>();
  for (const r of rawArr) {
    const cid = String(r?.criterion_id || r?.id || "").trim();
    if (cid) byId.set(cid, r);
  }

  const items: AiRubricItemResult[] = criteria.map((crit, idx) => {
    const match = byId.get(crit.id) || rawArr[idx];
    const rawStatus = String(match?.status || "").toLowerCase();
    let status: RubricGradeStatus = "missing";
    if (rawStatus === "met" || rawStatus === "dat" || rawStatus === "pass" || rawStatus === "full") {
      status = "met";
    } else if (rawStatus === "partial" || rawStatus === "mot_phan" || rawStatus === "half") {
      status = "partial";
    }

    const rawEarned = Number(match?.earned);
    let earned: number;
    if (status === "met") {
      earned = crit.points;
    } else if (status === "partial") {
      earned = Number.isFinite(rawEarned) && rawEarned > 0 && rawEarned < crit.points
        ? round2(rawEarned)
        : round2(crit.points * 0.5);
    } else {
      earned = 0;
    }

    return {
      criterion_id: crit.id,
      label: crit.label,
      status,
      max_points: crit.points,
      earned,
      reason: String(match?.reason || "").trim().slice(0, 400),
    };
  });

  return {
    items,
    suggested_score: computeRubricScoreFromItems(items, maxPoints),
  };
}

export function selectVisionCapableModel(params: {
  selectedModel: string;
  availableModels: Array<{ id: string; supports_vision?: boolean }>;
}): VisionModelPickResult {
  const models = params.availableModels || [];
  const current = models.find((m) => m.id === params.selectedModel);
  if (current?.supports_vision) {
    return { ok: true, model: current.id, switched: false };
  }
  const fallback = models.find((m) => Boolean(m.supports_vision));
  if (fallback) {
    return { ok: true, model: fallback.id, switched: true };
  }
  return {
    ok: false,
    error:
      "Key Gemini hiện tại không có model hỗ trợ đọc ảnh (Vision). Vào Tài khoản > Gemini API Key để quét lại.",
  };
}

export function parseJsonFromAiText(rawText: string): unknown {
  const trimmed = (rawText || "").trim();
  if (!trimmed) throw new Error("Empty AI response");
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
    if (fenced && fenced[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const firstObj = trimmed.indexOf("{");
    const lastObj = trimmed.lastIndexOf("}");
    if (firstObj >= 0 && lastObj > firstObj) {
      return JSON.parse(trimmed.slice(firstObj, lastObj + 1));
    }
    throw new Error("Could not parse JSON from AI response");
  }
}
