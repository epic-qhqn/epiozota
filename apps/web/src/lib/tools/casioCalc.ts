// Safe scientific expression evaluator inspired by Casio ClassWiz (no eval/Function).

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

const TOKEN_RE =
  /\d+(?:\.\d+)?|\.\d+|asin|acos|atan|sin|cos|tan|log|ln|abs|Ans|sqrt|cbrt|[-+*/×÷^()√∛π!eCPxX²³%]/g;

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
  if (!Number.isFinite(value)) return null;
  if (Math.abs(value - Math.round(value)) < 1e-10) return null;
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs > 1e9 || abs < 1e-7) return null;

  let bestNum = 1;
  let bestDen = 1;
  let bestErr = Math.abs(abs - 1);

  let h1 = 1;
  let h2 = 0;
  let k1 = 0;
  let k2 = 1;
  let b = abs;

  for (let i = 0; i < 20; i++) {
    const a = Math.floor(b);
    const auxH = a * h1 + h2;
    const auxK = a * k1 + k2;
    if (auxK > maxDen) break;
    h2 = h1;
    h1 = auxH;
    k2 = k1;
    k1 = auxK;
    const err = Math.abs(abs - h1 / k1);
    if (err < bestErr) {
      bestErr = err;
      bestNum = h1;
      bestDen = k1;
    }
    if (err < 1e-10) break;
    const frac = b - a;
    if (frac < 1e-12) break;
    b = 1 / frac;
  }

  if (bestErr < 1e-9 && bestDen > 1) {
    const g = gcd(bestNum, bestDen);
    return `${sign}${bestNum / g}/${bestDen / g}`;
  }
  return null;
}

export function formatCalcNumber(value: number): string {
  if (!Number.isFinite(value)) throw new Error("Math ERROR");
  if (Object.is(value, -0) || Math.abs(value) < 1e-14) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e12 || (abs > 0 && abs < 1e-6)) {
    return value.toExponential(8).replace(/\.?0+e/, "e");
  }
  return String(Number(value.toPrecision(12)));
}

export function formatEngineering(value: number): string {
  if (!Number.isFinite(value)) throw new Error("Math ERROR");
  if (value === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(value)));
  const engExp = Math.floor(exp / 3) * 3;
  const mant = Number((value / 10 ** engExp).toPrecision(10));
  return `${mant} × 10^${engExp}`;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) {
    throw new Error("Math ERROR");
  }
  let acc = 1;
  for (let i = 2; i <= n; i++) acc *= i;
  return acc;
}

function normalizeExpr(src: string): string {
  return src
    .replace(/\s+/g, "")
    .replace(/,/g, ".")
    .replace(/−/g, "-")
    .replace(/sin⁻¹|arcsin/g, "asin")
    .replace(/cos⁻¹|arccos/g, "acos")
    .replace(/tan⁻¹|arctan/g, "atan")
    .replace(/x⁻¹/g, "^(-1)")
    .replace(/pi/gi, "π");
}

export function evaluateCasio(
  raw: string,
  deg: boolean,
  ans: number,
  vars?: Record<string, number>
): CalcResult {
  const cleaned = normalizeExpr(raw);
  if (!cleaned) {
    return { value: 0, display: "0", fraction: null };
  }

  const tokens = cleaned.match(TOKEN_RE) ?? [];
  if (tokens.join("") !== cleaned) {
    throw new Error("Syntax ERROR");
  }

  let i = 0;
  const angleFactor = deg ? Math.PI / 180 : 1;

  const funcs: Record<string, (x: number) => number> = {
    sin: (x) => Math.sin(x * angleFactor),
    cos: (x) => Math.cos(x * angleFactor),
    tan: (x) => {
      if (deg && Math.abs(((x % 180) + 180) % 180 - 90) < 1e-10) {
        throw new Error("Math ERROR");
      }
      return Math.tan(x * angleFactor);
    },
    asin: (x) => {
      if (x < -1 || x > 1) throw new Error("Math ERROR");
      return Math.asin(x) / angleFactor;
    },
    acos: (x) => {
      if (x < -1 || x > 1) throw new Error("Math ERROR");
      return Math.acos(x) / angleFactor;
    },
    atan: (x) => Math.atan(x) / angleFactor,
    log: (x) => {
      if (x <= 0) throw new Error("Math ERROR");
      return Math.log10(x);
    },
    ln: (x) => {
      if (x <= 0) throw new Error("Math ERROR");
      return Math.log(x);
    },
    abs: Math.abs,
    "√": (x) => {
      if (x < 0) throw new Error("Math ERROR");
      return Math.sqrt(x);
    },
    sqrt: (x) => {
      if (x < 0) throw new Error("Math ERROR");
      return Math.sqrt(x);
    },
    "∛": Math.cbrt,
    cbrt: Math.cbrt,
  };

  const peek = () => tokens[i];

  const parseAtom = (): number => {
    const tok = tokens[i++];
    if (!tok) throw new Error("Syntax ERROR");
    if (tok === "(") {
      const val = parseSum();
      if (tokens[i] === ")") i++;
      return val;
    }
    if (tok in funcs) {
      return funcs[tok](parseUnary());
    }
    if (tok === "π") return Math.PI;
    if (tok === "e") return Math.E;
    if (tok === "Ans") return ans;
    if (tok === "x" || tok === "X") {
      if (vars && Number.isFinite(vars.x)) return vars.x;
      throw new Error("Syntax ERROR");
    }
    if (/^\d|\./.test(tok)) {
      const n = Number(tok);
      if (!Number.isFinite(n)) throw new Error("Syntax ERROR");
      return n;
    }
    throw new Error("Syntax ERROR");
  };

  const parsePostfix = (): number => {
    let val = parseAtom();
    while (i < tokens.length) {
      const t = peek();
      if (t === "!") {
        i++;
        val = factorial(val);
      } else if (t === "²") {
        i++;
        val = val * val;
      } else if (t === "³") {
        i++;
        val = val * val * val;
      } else if (t === "%") {
        i++;
        val = val / 100;
      } else {
        break;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parsePostfix();
    if (peek() !== "^") return base;
    i++;
    const exp = parseUnary();
    const res = base ** exp;
    if (!Number.isFinite(res)) throw new Error("Math ERROR");
    return res;
  };

  const parseUnary = (): number => {
    if (peek() === "-") {
      i++;
      return -parseUnary();
    }
    if (peek() === "+") {
      i++;
      return parseUnary();
    }
    return parsePower();
  };

  const parseComb = (): number => {
    let val = parseUnary();
    while (peek() === "C" || peek() === "P") {
      const op = tokens[i++];
      const r = parseUnary();
      if (!Number.isInteger(val) || !Number.isInteger(r) || val < 0 || r < 0 || r > val) {
        throw new Error("Math ERROR");
      }
      if (op === "C") {
        val = factorial(val) / (factorial(r) * factorial(val - r));
      } else {
        val = factorial(val) / factorial(val - r);
      }
    }
    return val;
  };

  const parseProduct = (): number => {
    let val = parseComb();
    while (i < tokens.length && !["+", "-", ")"].includes(peek() || "")) {
      const t = peek();
      if (t === "×" || t === "*") {
        i++;
        val *= parseComb();
      } else if (t === "÷" || t === "/") {
        i++;
        const rhs = parseComb();
        if (rhs === 0) throw new Error("Math ERROR");
        val /= rhs;
      } else {
        // Implicit multiplication (e.g. 2π, 2(3+4), 3sin(30), 3x)
        val *= parseComb();
      }
    }
    return val;
  };

  const parseSum = (): number => {
    let val = parseProduct();
    while (peek() === "+" || peek() === "-") {
      const op = tokens[i++];
      const rhs = parseProduct();
      val = op === "+" ? val + rhs : val - rhs;
    }
    return val;
  };

  const rawResult = parseSum();
  if (i < tokens.length) {
    throw new Error("Syntax ERROR");
  }
  const value = Math.abs(rawResult) < 1e-14 ? 0 : Number(rawResult.toPrecision(12));
  if (!Number.isFinite(value)) {
    throw new Error("Math ERROR");
  }
  return {
    value,
    display: formatCalcNumber(value),
    fraction: toFractionString(value),
  };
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
