// Polynomial (degree 2, 3) and linear system (2x2, 3x3) equation solver.

const fmt = (x: number): string => {
  if (!Number.isFinite(x) || Math.abs(x) < 1e-12) return "0";
  return String(Number(x.toPrecision(10)));
};

function solveQuadratic(a: number, b: number, c: number): string[] {
  let d = b * b - 4 * a * c;
  if (Math.abs(d) <= 1e-9 * (b * b + Math.abs(4 * a * c))) d = 0;
  const re = -b / (2 * a);
  const im = Math.sqrt(Math.abs(d)) / Math.abs(2 * a);
  if (d === 0) return [`x (kép) = ${fmt(re)}`];
  if (d > 0) return [`x1 = ${fmt(re + im)}`, `x2 = ${fmt(re - im)}`];
  return [`x1 = ${fmt(re)} + ${fmt(im)}i`, `x2 = ${fmt(re)} - ${fmt(im)}i`];
}

export function solvePolynomial(coeffs: number[]): string[] {
  if (!coeffs.every(Number.isFinite) || coeffs[0] === 0) {
    return ["Nhập đủ hệ số, hệ số a phải khác 0"];
  }
  if (coeffs.length === 3) {
    return solveQuadratic(coeffs[0], coeffs[1], coeffs[2]);
  }
  if (coeffs.length !== 4) {
    return ["Chỉ hỗ trợ phương trình bậc 2 và bậc 3"];
  }
  const [a, b, c, d] = coeffs;
  const f = (x: number) => ((a * x + b) * x + c) * x + d;
  let hi = 1 + Math.max(Math.abs(b), Math.abs(c), Math.abs(d)) / Math.abs(a);
  let lo = -hi;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (fm === 0) {
      lo = mid;
      hi = mid;
      break;
    }
    if (fm * a > 0) hi = mid;
    else lo = mid;
  }
  let r1 = (lo + hi) / 2;
  if (Math.abs(r1 - Math.round(r1)) < 1e-9 && Math.abs(f(Math.round(r1))) < 1e-8) {
    r1 = Math.round(r1);
  }
  const rest = solveQuadratic(a, b + a * r1, c + (b + a * r1) * r1).map((t) =>
    t.replace("x2", "x3").replace("x1", "x2")
  );
  return [`x1 = ${fmt(r1)}`, ...rest];
}

export function solveLinearSystem(rows: number[][]): string[] {
  const mat = rows.map((r) => [...r]);
  const n = mat.length;
  if (!mat.flat().every(Number.isFinite)) {
    return ["Nhập đủ hệ số"];
  }
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) {
      if (Math.abs(mat[r][c]) > Math.abs(mat[pivot][c])) pivot = r;
    }
    if (Math.abs(mat[pivot][c]) < 1e-10) {
      return ["Hệ vô nghiệm hoặc vô số nghiệm"];
    }
    [mat[c], mat[pivot]] = [mat[pivot], mat[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const factor = mat[r][c] / mat[c][c];
      mat[r] = mat[r].map((val, j) => val - factor * mat[c][j]);
    }
  }
  const labels = ["x", "y", "z"];
  return mat.map((row, idx) => `${labels[idx]} = ${fmt(row[n] / row[idx])}`);
}
