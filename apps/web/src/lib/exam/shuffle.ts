/** Deterministic seeded PRNG & shuffle helpers so exam question/option order stays stable per attempt. */
import type { ExamOnlineConfig, GroupDTO } from "../types";

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  const rand = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildShuffledExamGroups(
  groups: GroupDTO[],
  cfg: Pick<ExamOnlineConfig, "shuffle_groups_mode" | "shuffle_questions" | "shuffle_options">,
  seed: number
): GroupDTO[] {
  let out = groups.map((g, gi) => {
    let qs = g.questions.map((q, qi) => ({
      ...q,
      options:
        cfg.shuffle_options && q.type === "mcq"
          ? seededShuffle(q.options, seed + gi * 1000 + qi * 37)
          : q.options,
    }));
    if (cfg.shuffle_questions && !g.fixed_order) {
      qs = seededShuffle(qs, seed + gi * 997);
    }
    return { ...g, questions: qs };
  });
  if (cfg.shuffle_groups_mode === "all") {
    out = seededShuffle(out, seed + 7919);
  }
  return out;
}
