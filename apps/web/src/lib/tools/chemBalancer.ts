/** Pure TypeScript exact-rational chemical equation balancer (Gaussian elimination over BigInt fractions). */

interface Frac {
  n: bigint;
  d: bigint;
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function lcmBig(a: bigint, b: bigint): bigint {
  const x = a < 0n ? -a : a;
  const y = b < 0n ? -b : b;
  return x === 0n || y === 0n ? 0n : (x / gcdBig(x, y)) * y;
}

function normFrac(n: bigint, d: bigint): Frac {
  if (d === 0n) throw new Error("Division by zero");
  if (n === 0n) return { n: 0n, d: 1n };
  const sign = d < 0n ? -1n : 1n;
  const g = gcdBig(n, d);
  return { n: (n * sign) / g, d: (d * sign) / g };
}

const fAdd = (a: Frac, b: Frac): Frac => normFrac(a.n * b.d + b.n * a.d, a.d * b.d);
const fSub = (a: Frac, b: Frac): Frac => normFrac(a.n * b.d - b.n * a.d, a.d * b.d);
const fMul = (a: Frac, b: Frac): Frac => normFrac(a.n * b.n, a.d * b.d);
const fDiv = (a: Frac, b: Frac): Frac => normFrac(a.n * b.d, a.d * b.n);

function parseFormula(formula: string): Record<string, number> {
  const clean = formula.trim().replace(/^\d+/, "").replace(/\s+/g, "");
  const stack: Record<string, number>[] = [{}];
  let i = 0;

  while (i < clean.length) {
    const ch = clean[i];
    if (ch === "(" || ch === "[") {
      stack.push({});
      i += 1;
    } else if (ch === ")" || ch === "]") {
      i += 1;
      let numStr = "";
      while (i < clean.length && /\d/.test(clean[i])) {
        numStr += clean[i];
        i += 1;
      }
      const mult = numStr ? parseInt(numStr, 10) : 1;
      const top = stack.pop();
      if (!top || stack.length === 0) throw new Error(`Dấu ngoặc không hợp lệ trong "${formula}".`);
      const parent = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(top)) {
        parent[el] = (parent[el] || 0) + cnt * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      let el = ch;
      i += 1;
      while (i < clean.length && /[a-z]/.test(clean[i])) {
        el += clean[i];
        i += 1;
      }
      let numStr = "";
      while (i < clean.length && /\d/.test(clean[i])) {
        numStr += clean[i];
        i += 1;
      }
      const cnt = numStr ? parseInt(numStr, 10) : 1;
      const top = stack[stack.length - 1];
      top[el] = (top[el] || 0) + cnt;
    } else {
      throw new Error(`Ký tự không hợp lệ "${ch}" trong "${formula}".`);
    }
  }

  if (stack.length !== 1) throw new Error(`Thiếu dấu ngoặc đóng trong "${formula}".`);
  return stack[0];
}

export interface BalancedChemResult {
  ok: boolean;
  error?: string;
  plain: string;
  latex: string;
  left: { formula: string; coeff: number }[];
  right: { formula: string; coeff: number }[];
  checks: { element: string; left: number; right: number; ok: boolean }[];
}

function formulaToLatex(f: string): string {
  return f.replace(/(\d+)/g, "_{$1}");
}

export function balanceChemicalEquation(input: string): BalancedChemResult {
  try {
    const raw = input
      .trim()
      .replace(/→|->|-->|==|⇌|<=>/g, "=")
      .replace(/[↑↓]/g, "");
    const sides = raw.split("=");
    if (sides.length !== 2) {
      return {
        ok: false,
        error: "Vui lòng phân tách 2 vế bằng dấu = hoặc -> (VD: KMnO4 + HCl = KCl + MnCl2 + H2O + Cl2).",
        plain: "",
        latex: "",
        left: [],
        right: [],
        checks: [],
      };
    }

    const leftFormulas = sides[0].split("+").map((s) => s.trim().replace(/^\d+/, "")).filter(Boolean);
    const rightFormulas = sides[1].split("+").map((s) => s.trim().replace(/^\d+/, "")).filter(Boolean);
    if (leftFormulas.length === 0 || rightFormulas.length === 0) {
      return { ok: false, error: "Mỗi vế phải có ít nhất 1 chất.", plain: "", latex: "", left: [], right: [], checks: [] };
    }

    const allFormulas = [...leftFormulas, ...rightFormulas];
    const parsed = allFormulas.map((f) => parseFormula(f));
    const elements: string[] = [];
    for (const map of parsed) {
      for (const el of Object.keys(map)) {
        if (!elements.includes(el)) elements.push(el);
      }
    }

    const rows = elements.length;
    const cols = allFormulas.length;
    // Build matrix A * x = 0 (left positive, right negative)
    const mat: Frac[][] = elements.map((el) =>
      allFormulas.map((_, ci) => {
        const cnt = parsed[ci][el] || 0;
        const signed = ci < leftFormulas.length ? cnt : -cnt;
        return { n: BigInt(signed), d: 1n };
      })
    );

    // Gaussian elimination to RREF
    let pivotRow = 0;
    const pivotCols: number[] = [];
    for (let c = 0; c < cols && pivotRow < rows; c++) {
      let sel = -1;
      for (let r = pivotRow; r < rows; r++) {
        if (mat[r][c].n !== 0n) {
          sel = r;
          break;
        }
      }
      if (sel === -1) continue;
      [mat[pivotRow], mat[sel]] = [mat[sel], mat[pivotRow]];
      const pv = mat[pivotRow][c];
      for (let k = c; k < cols; k++) mat[pivotRow][k] = fDiv(mat[pivotRow][k], pv);
      for (let r = 0; r < rows; r++) {
        if (r === pivotRow || mat[r][c].n === 0n) continue;
        const factor = mat[r][c];
        for (let k = c; k < cols; k++) {
          mat[r][k] = fSub(mat[r][k], fMul(factor, mat[pivotRow][k]));
        }
      }
      pivotCols.push(c);
      pivotRow += 1;
    }

    // Set last column (or first free variable) = 1
    const freeCols = Array.from({ length: cols }, (_, i) => i).filter((c) => !pivotCols.includes(c));
    if (freeCols.length === 0) {
      return { ok: false, error: "Không tìm thấy nghiệm cân bằng không tầm thường.", plain: "", latex: "", left: [], right: [], checks: [] };
    }

    const sol: Frac[] = Array.from({ length: cols }, () => ({ n: 0n, d: 1n }));
    for (const fc of freeCols) sol[fc] = { n: 1n, d: 1n };
    for (let r = pivotCols.length - 1; r >= 0; r--) {
      const pc = pivotCols[r];
      let sum: Frac = { n: 0n, d: 1n };
      for (const fc of freeCols) {
        sum = fAdd(sum, fMul(mat[r][fc], sol[fc]));
      }
      sol[pc] = normFrac(-sum.n, sum.d);
    }

    // Scale fractions to smallest positive integers
    let commonDen = 1n;
    for (const f of sol) commonDen = lcmBig(commonDen, f.d);
    const ints = sol.map((f) => (f.n * commonDen) / f.d);
    const absInts = ints.map((x) => (x < 0n ? -x : x));
    if (absInts.some((x) => x === 0n)) {
      return { ok: false, error: "Phương trình chưa hợp lệ hoặc có hệ số bằng 0.", plain: "", latex: "", left: [], right: [], checks: [] };
    }
    let gAll = absInts[0];
    for (const x of absInts.slice(1)) gAll = gcdBig(gAll, x);
    const coeffs = ints.map((x) => Number((x < 0n ? -x : x) / gAll));

    const left = leftFormulas.map((formula, i) => ({ formula, coeff: coeffs[i] }));
    const right = rightFormulas.map((formula, i) => ({ formula, coeff: coeffs[leftFormulas.length + i] }));

    const checks = elements.map((el) => {
      const lSum = left.reduce((acc, item, idx) => acc + item.coeff * (parsed[idx][el] || 0), 0);
      const rSum = right.reduce(
        (acc, item, idx) => acc + item.coeff * (parsed[leftFormulas.length + idx][el] || 0),
        0
      );
      return { element: el, left: lSum, right: rSum, ok: lSum === rSum };
    });

    const fmtPlain = (items: { formula: string; coeff: number }[]) =>
      items.map((x) => (x.coeff > 1 ? `${x.coeff} ${x.formula}` : x.formula)).join(" + ");
    const fmtLatex = (items: { formula: string; coeff: number }[]) =>
      items
        .map((x) => `${x.coeff > 1 ? `${x.coeff}\\,` : ""}\\mathrm{${formulaToLatex(x.formula)}}`)
        .join(" + ");

    return {
      ok: checks.every((c) => c.ok),
      plain: `${fmtPlain(left)} → ${fmtPlain(right)}`,
      latex: `${fmtLatex(left)} \\rightarrow ${fmtLatex(right)}`,
      left,
      right,
      checks,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không thể cân bằng phương trình.",
      plain: "",
      latex: "",
      left: [],
      right: [],
      checks: [],
    };
  }
}
