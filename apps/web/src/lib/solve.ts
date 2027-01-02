const fmt = (x: number) => String(Number(x.toPrecision(10)) || 0);

function quadratic(a: number, b: number, c: number): string[] {
  let d = b * b - 4 * a * c;
  if (Math.abs(d) <= 1e-9 * (b * b + Math.abs(4 * a * c))) d = 0;
  const re = -b / (2 * a), im = Math.sqrt(Math.abs(d)) / Math.abs(2 * a);
  if (d === 0) return [`x (kép) = ${fmt(re)}`];
  if (d > 0) return [`x₁ = ${fmt(re + im)}`, `x₂ = ${fmt(re - im)}`];
  return [`x₁ = ${fmt(re)} + ${fmt(im)}i`, `x₂ = ${fmt(re)} − ${fmt(im)}i`];
}

// Hệ số từ bậc cao xuống: [a, b, c] hoặc [a, b, c, d]
export function solvePoly(k: number[]): string[] {
  if (!k.every(Number.isFinite) || k[0] === 0) return ["Nhập đủ hệ số, hệ số a phải khác 0"];
  if (k.length === 3) return quadratic(k[0], k[1], k[2]);
  const [a, b, c, d] = k;
  const f = (x: number) => ((a * x + b) * x + c) * x + d;
  let hi = 1 + Math.max(Math.abs(b), Math.abs(c), Math.abs(d)) / Math.abs(a);
  let lo = -hi;
  for (let i = 0; i < 200; i++) {
    const m = (lo + hi) / 2;
    if (f(m) === 0) { lo = hi = m; break; }
    if (f(m) * a > 0) hi = m; else lo = m;
  }
  let r = (lo + hi) / 2;
  if (Math.abs(r - Math.round(r)) < 1e-9 && f(Math.round(r)) === 0) r = Math.round(r);
  const rest = quadratic(a, b + a * r, c + (b + a * r) * r).map((t) => t.replace("x₂", "x₃").replace("x₁", "x₂"));
  return [`x₁ = ${fmt(r)}`, ...rest];
}

// Mỗi hàng: hệ số các ẩn rồi đến vế phải
export function solveSystem(rows: number[][]): string[] {
  const M = rows.map((r) => [...r]);
  const n = M.length;
  if (!M.flat().every(Number.isFinite)) return ["Nhập đủ hệ số"];
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-10) return ["Hệ vô nghiệm hoặc vô số nghiệm"];
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = M[r][c] / M[c][c];
      M[r] = M[r].map((v, j) => v - k * M[c][j]);
    }
  }
  return M.map((r, i) => `${"xyz"[i]} = ${fmt(r[n] / r[i])}`);
}
