// Scientific expression engine powered by mathjs (no eval/Function).
import { all, create, type MathJsInstance } from "mathjs";

export interface CalcResult {
  value: number;
  display: string;
  fraction: string | null;
}

export interface TableRow {
  x: number;
  fx: string;
}

export interface StatsResult {
  n: number;
  sum: number;
  mean: number;
  popStd: number;
  sampleStd: number;
  min: number;
  max: number;
}

export interface BaseNResult {
  dec: string;
  hex: string;
  bin: string;
  oct: string;
}

const math: MathJsInstance = create(all, {
  number: "number",
});

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function toFractionString(value: number, maxDen = 10000): string | null {
  if (!Number.isFinite(value) || Number.isInteger(value)) return null;
  if (Math.abs(value) > 1e7) return null;
  const sign = value < 0 ? "-" : "";
  const x = Math.abs(value);
  let bestNum = 1;
  let bestDen = 1;
  let bestErr = Math.abs(x - 1);

  for (let den = 1; den <= maxDen; den++) {
    const num = Math.round(x * den);
    const err = Math.abs(x - num / den);
    if (err < bestErr) {
      bestErr = err;
      bestNum = num;
      bestDen = den;
      if (err < 1e-10) break;
    }
  }
  if (bestErr > 1e-8 || bestDen === 1) return null;
  const g = gcd(bestNum, bestDen);
  return `${sign}${bestNum / g}/${bestDen / g}`;
}

export function formatCalcNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error("Math ERROR");
  }
  const clean = Math.abs(value) < 1e-12 ? 0 : value;
  const rounded = Number(clean.toPrecision(12));
  if (Math.abs(rounded) >= 1e10 || (rounded !== 0 && Math.abs(rounded) < 1e-6)) {
    return rounded.toExponential(6).replace(/\.?0+e/, "e");
  }
  return String(rounded);
}

export function formatEngineering(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(value)) / 3) * 3;
  const mantissa = Number((value / 10 ** exp).toPrecision(6));
  return `${mantissa} × 10^${exp}`;
}

function normalizeForMathjs(raw: string): string {
  let s = raw
    .trim()
    .replace(/\s+/g, "")
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/x⁻¹/g, "^(-1)")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/∛\(/g, "cbrt(")
    .replace(/∛(\d+(?:\.\d+)?|x|pi|e)/g, "cbrt($1)")
    .replace(/√\(/g, "sqrt(")
    .replace(/√(\d+(?:\.\d+)?|x|pi|e)/g, "sqrt($1)")
    .replace(/X/g, "x");

  // Convert Casio nCr / nPr infix syntax: 5C2 -> nCr(5,2), 5P2 -> nPr(5,2)
  s = s.replace(/(\d+(?:\.\d+)?|\))C(\d+(?:\.\d+)?|\()/g, "nCr($1,$2)");
  s = s.replace(/(\d+(?:\.\d+)?|\))P(\d+(?:\.\d+)?|\()/g, "nPr($1,$2)");

  // Convert percentage postfix: 50% -> (50/100)
  s = s.replace(/(\d+(?:\.\d+)?|\))%/g, "($1/100)");

  return s;
}

function buildScope(deg: boolean, ans: number, vars?: Record<string, number>) {
  const toRad = (v: number) => (deg ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (deg ? (v * 180) / Math.PI : v);

  return {
    Ans: ans,
    ans,
    pi: Math.PI,
    e: Math.E,
    sin: (v: number) => Math.sin(toRad(v)),
    cos: (v: number) => Math.cos(toRad(v)),
    tan: (v: number) => {
      const r = toRad(v);
      if (Math.abs(Math.cos(r)) < 1e-12) throw new Error("Math ERROR");
      return Math.tan(r);
    },
    asin: (v: number) => {
      if (v < -1 || v > 1) throw new Error("Math ERROR");
      return fromRad(Math.asin(v));
    },
    acos: (v: number) => {
      if (v < -1 || v > 1) throw new Error("Math ERROR");
      return fromRad(Math.acos(v));
    },
    atan: (v: number) => fromRad(Math.atan(v)),
    log: (v: number) => {
      if (v <= 0) throw new Error("Math ERROR");
      return Math.log10(v);
    },
    ln: (v: number) => {
      if (v <= 0) throw new Error("Math ERROR");
      return Math.log(v);
    },
    sqrt: (v: number) => {
      if (v < 0) throw new Error("Math ERROR");
      return Math.sqrt(v);
    },
    cbrt: (v: number) => Math.cbrt(v),
    abs: (v: number) => Math.abs(v),
    nCr: (n: number, r: number) => {
      if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
        throw new Error("Math ERROR");
      }
      return Number(math.combinations(n, r));
    },
    nPr: (n: number, r: number) => {
      if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
        throw new Error("Math ERROR");
      }
      return Number(math.permutations(n, r));
    },
    gcd: (a: number, b: number) => Number(math.gcd(Math.round(a), Math.round(b))),
    lcm: (a: number, b: number) => Number(math.lcm(Math.round(a), Math.round(b))),
    ...(vars || {}),
  };
}

export function evaluateCasio(
  raw: string,
  deg: boolean,
  ans: number,
  vars?: Record<string, number>
): CalcResult {
  const cleaned = normalizeForMathjs(raw);
  if (!cleaned) {
    return { value: 0, display: "0", fraction: null };
  }

  let rawResult: unknown;
  try {
    rawResult = math.evaluate(cleaned, buildScope(deg, ans, vars));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("Math ERROR")) throw new Error("Math ERROR");
    throw new Error("Syntax ERROR");
  }

  if (typeof rawResult === "function" || rawResult === undefined || rawResult === null) {
    throw new Error("Syntax ERROR");
  }

  const num = Number(rawResult);
  if (!Number.isFinite(num)) {
    throw new Error("Math ERROR");
  }

  const value = Math.abs(num) < 1e-14 ? 0 : Number(num.toPrecision(12));
  return {
    value,
    display: formatCalcNumber(value),
    fraction: toFractionString(value),
  };
}

/** 4th-order central finite difference derivative d/dx f(x) at x0. */
export function numericalDerivative(expr: string, x0: number, deg: boolean): number {
  const h = Math.max(1e-5, Math.abs(x0) * 1e-5);
  const f = (x: number) => evaluateCasio(expr, deg, 0, { x }).value;
  const val = (-f(x0 + 2 * h) + 8 * f(x0 + h) - 8 * f(x0 - h) + f(x0 - 2 * h)) / (12 * h);
  if (!Number.isFinite(val)) throw new Error("Math ERROR");
  return Math.abs(val) < 1e-12 ? 0 : Number(val.toPrecision(10));
}

/** Composite Simpson's rule numerical integral from a to b. */
export function numericalIntegral(
  expr: string,
  a: number,
  b: number,
  deg: boolean,
  steps = 200
): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("Math ERROR");
  if (a === b) return 0;
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  const f = (x: number) => evaluateCasio(expr, deg, 0, { x }).value;
  let sum = f(a) + f(b);
  for (let i = 1; i < n; i++) {
    sum += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
  }
  const res = (h / 3) * sum;
  if (!Number.isFinite(res)) throw new Error("Math ERROR");
  return Math.abs(res) < 1e-12 ? 0 : Number(res.toPrecision(10));
}

/** Numeric equation solver for f(x)=0 or lhs=rhs using Newton-Raphson. */
export function solveEquationNumeric(expr: string, guess: number, deg: boolean): number {
  const trimmed = expr.trim();
  if (!trimmed) throw new Error("Syntax ERROR");
  const normalized = trimmed.includes("=")
    ? (() => {
        const [lhs, rhs] = trimmed.split("=", 2);
        return `(${lhs})-(${rhs})`;
      })()
    : trimmed;

  const f = (x: number) => evaluateCasio(normalized, deg, 0, { x }).value;
  let x = Number.isFinite(guess) ? guess : 1;

  for (let i = 0; i < 80; i++) {
    const fx = f(x);
    if (Math.abs(fx) < 1e-10) {
      return Math.abs(x) < 1e-12 ? 0 : Number(x.toPrecision(10));
    }
    const dfx = numericalDerivative(normalized, x, deg);
    if (Math.abs(dfx) < 1e-12) {
      x += 0.37;
      continue;
    }
    const next = x - fx / dfx;
    if (!Number.isFinite(next)) throw new Error("Không tìm được nghiệm");
    if (Math.abs(next - x) < 1e-11) {
      return Math.abs(next) < 1e-12 ? 0 : Number(next.toPrecision(10));
    }
    x = next;
  }
  if (Math.abs(f(x)) < 1e-6) {
    return Math.abs(x) < 1e-12 ? 0 : Number(x.toPrecision(10));
  }
  throw new Error("Không hội tụ");
}

export function generateFunctionTable(
  expr: string,
  start: number,
  end: number,
  step: number,
  deg: boolean
): TableRow[] {
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(step) || step <= 0) {
    return [];
  }
  if (end < start) return [];
  const rows: TableRow[] = [];
  const maxRows = 41;
  for (let i = 0; i < maxRows; i++) {
    const x = Number((start + i * step).toPrecision(10));
    if (x > end + step * 1e-6) break;
    try {
      const res = evaluateCasio(expr, deg, 0, { x });
      rows.push({ x, fx: res.display });
    } catch {
      rows.push({ x, fx: "ERROR" });
    }
  }
  return rows;
}

export function computeStats(values: number[]): StatsResult {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) {
    throw new Error("Không có dữ liệu số hợp lệ");
  }
  const n = valid.length;
  const sum = valid.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const sqDiffSum = valid.reduce((a, b) => a + (b - mean) ** 2, 0);
  const popStd = Math.sqrt(sqDiffSum / n);
  const sampleStd = n > 1 ? Math.sqrt(sqDiffSum / (n - 1)) : 0;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  return {
    n,
    sum: Number(sum.toPrecision(10)),
    mean: Number(mean.toPrecision(10)),
    popStd: Number(popStd.toPrecision(10)),
    sampleStd: Number(sampleStd.toPrecision(10)),
    min,
    max,
  };
}

export function convertBaseN(raw: string, fromBase: 10 | 16 | 2 | 8): BaseNResult {
  const cleaned = raw.trim().replace(/\s+/g, "").toUpperCase();
  if (!cleaned) {
    return { dec: "0", hex: "0", bin: "0", oct: "0" };
  }
  const validators: Record<10 | 16 | 2 | 8, RegExp> = {
    10: /^-?\d+$/,
    16: /^-?[0-9A-F]+$/,
    2: /^-?[01]+$/,
    8: /^-?[0-7]+$/,
  };
  if (!validators[fromBase].test(cleaned)) {
    throw new Error("Syntax ERROR");
  }
  const num = parseInt(cleaned, fromBase);
  if (!Number.isSafeInteger(num)) {
    throw new Error("Math ERROR");
  }
  return {
    dec: num.toString(10),
    hex: num.toString(16).toUpperCase(),
    bin: num.toString(2),
    oct: num.toString(8),
  };
}

export function exprToLatex(src: string): string {
  if (!src.trim()) return "";
  let s = src
    .replace(/\s+/g, "")
    .replace(/−/g, "-")
    .replace(/x⁻¹/g, "^{-1}")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/×10\^\(([^)]*)\)/g, "\\times 10^{$1}")
    .replace(/×/g, "\\times ")
    .replace(/\*/g, "\\times ")
    .replace(/÷/g, "\\div ")
    .replace(/π/g, "\\pi ")
    .replace(/asin\(/g, "\\sin^{-1}(")
    .replace(/acos\(/g, "\\cos^{-1}(")
    .replace(/atan\(/g, "\\tan^{-1}(")
    .replace(/sin\(/g, "\\sin(")
    .replace(/cos\(/g, "\\cos(")
    .replace(/tan\(/g, "\\tan(")
    .replace(/log\(/g, "\\log(")
    .replace(/ln\(/g, "\\ln(")
    .replace(/√\(([^)]*)\)/g, "\\sqrt{$1}")
    .replace(/√(\d+(?:\.\d+)?|x|π|e)/g, "\\sqrt{$1}")
    .replace(/∛\(([^)]*)\)/g, "\\sqrt[3]{$1}")
    .replace(/∛(\d+(?:\.\d+)?|x|π|e)/g, "\\sqrt[3]{$1}")
    .replace(/abs\(([^)]*)\)/g, "\\left|$1\\right|")
    .replace(/([a-zA-Z0-9\\]+)\/([a-zA-Z0-9\\]+)/g, "\\frac{$1}{$2}")
    .replace(/\^(\([^)]+\))/g, "^{$1}");
  s = s.replace(/\^{\(([^)]+)\)}/g, "^{$1}");
  return s;
}
