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

// Cân bằng phương trình, hỗ trợ ngoặc và ion (Fe^2+, MnO4^-)
export function balance(eq: string): string {
  const sides = eq.split(/->|=|→/);
  if (sides.length !== 2) throw new Error("Cần đúng một dấu = hoặc ->");
  const names = sides.map((s) => s.split(/\s+\+\s+/).map((x) => x.trim()).filter(Boolean));
  const all = [...names[0], ...names[1]];
  const parse = (f: string) => {
    const [body, q] = f.split("^");
    const st: Record<string, number>[] = [{}];
    for (const m of body.matchAll(/([A-Z][a-z]?)(\d*)|(\()|\)(\d*)/g)) {
      const top = st[st.length - 1];
      if (m[1]) top[m[1]] = (top[m[1]] ?? 0) + Number(m[2] || 1);
      else if (m[3]) st.push({});
      else { const g = st.pop()!; for (const e in g) st[st.length - 1][e] = (st[st.length - 1][e] ?? 0) + g[e] * Number(m[4] || 1); }
    }
    if (q) st[0]["điện tích"] = (q.endsWith("-") ? -1 : 1) * Number(q.slice(0, -1) || 1);
    return st[0];
  };
  const comp = all.map(parse);
  const els = [...new Set(comp.flatMap(Object.keys))];
  const M = els.map((e) => comp.map((c, j) => (c[e] ?? 0) * (j < names[0].length ? 1 : -1)));
  const piv: number[] = [];
  for (let c = 0, r = 0; c < all.length && r < M.length; c++) {
    const p = M.findIndex((row, x) => x >= r && Math.abs(row[c]) > 1e-9);
    if (p < 0) continue;
    [M[r], M[p]] = [M[p], M[r]];
    M[r] = M[r].map((v) => v / M[r][c]);
    M.forEach((row, x) => { if (x !== r) { const f = row[c]; M[x] = row.map((v, y) => v - f * M[r][y]); } });
    piv.push(c); r++;
  }
  if (all.length - piv.length !== 1) throw new Error("Không có bộ hệ số duy nhất, hãy kiểm tra lại các chất");
  const free = all.findIndex((_, j) => !piv.includes(j));
  const x = all.map((_, j) => (j === free ? 1 : -M[piv.indexOf(j)][free]));
  for (let n = 1; n <= 10000; n++) {
    const v = x.map((a) => a * n);
    if (v.every((a) => a > 0.5 && Math.abs(a - Math.round(a)) < 1e-6)) {
      const out = all.map((f, j) => (Math.round(v[j]) === 1 ? "" : Math.round(v[j]) + " ") + f);
      return out.slice(0, names[0].length).join(" + ") + " → " + out.slice(names[0].length).join(" + ");
    }
  }
  throw new Error("Không cân bằng được");
}
