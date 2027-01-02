// Bộ tính biểu thức (không dùng eval)
export function evaluate(src: string, deg: boolean, ans: number): number {
  const t = src.match(/\d+(\.\d+)?|asin|acos|atan|sin|cos|tan|log|ln|Ans|[-+×÷^()√π!eC]/g) ?? [];
  if (t.join("") !== src.replace(/\s/g, "")) throw new Error();
  let i = 0;
  const k = deg ? Math.PI / 180 : 1;
  const fn: Record<string, (x: number) => number> = {
    sin: (x) => Math.sin(x * k), cos: (x) => Math.cos(x * k), tan: (x) => Math.tan(x * k),
    asin: (x) => Math.asin(x) / k, acos: (x) => Math.acos(x) / k, atan: (x) => Math.atan(x) / k,
    log: Math.log10, ln: Math.log, "√": Math.sqrt,
  };
  const fact = (n: number): number => {
    if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error();
    return n < 2 ? 1 : n * fact(n - 1);
  };
  const atom = (): number => {
    const c = t[i++];
    if (c === "(") { const v = sum(); if (t[i] === ")") i++; return v; }
    if (c in fn) return fn[c](unary());
    if (c === "π") return Math.PI;
    if (c === "e") return Math.E;
    if (c === "Ans") return ans;
    if (/^\d/.test(c ?? "")) return Number(c);
    throw new Error();
  };
  const postfix = () => { let v = atom(); while (t[i] === "!") { i++; v = fact(v); } return v; };
  const power = (): number => { const b = postfix(); if (t[i] !== "^") return b; i++; return b ** unary(); };
  const unary = (): number => (t[i] === "-" ? (i++, -unary()) : power());
  const comb = () => { let v = unary(); while (t[i] === "C") { i++; const r = unary(); v = fact(v) / fact(r) / fact(v - r); } return v; };
  const product = () => {
    let v = comb();
    while (i < t.length && !["+", "-", ")"].includes(t[i])) {
      if (t[i] === "×") { i++; v *= comb(); }
      else if (t[i] === "÷") { i++; v /= comb(); }
      else v *= comb(); // nhân ẩn: 2π
    }
    return v;
  };
  const sum = (): number => { let v = product(); while (t[i] === "+" || t[i] === "-") v += t[i++] === "+" ? product() : -product(); return v; };
  const out = sum();
  if (i < t.length || !Number.isFinite(out)) throw new Error();
  return Number(out.toPrecision(12));
}

