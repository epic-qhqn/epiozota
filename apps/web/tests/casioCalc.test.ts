import assert from "node:assert/strict";
import test from "node:test";
import {
  computeStats,
  convertBaseN,
  evaluateCasio,
  exprToLatex,
  formatEngineering,
  generateFunctionTable,
  numericalDerivative,
  numericalIntegral,
  solveEquationNumeric,
  toFractionString,
} from "../src/lib/tools/casioCalc.ts";
import { solveLinearSystem, solvePolynomial } from "../src/lib/tools/equationSolver.ts";

test("evaluateCasio computes arithmetic, implicit multiply, and trig in Deg/Rad", () => {
  assert.equal(evaluateCasio("2+3×4", true, 0).value, 14);
  assert.equal(evaluateCasio("sin(30)+cos(60)", true, 0).value, 1);
  assert.equal(evaluateCasio("sin(π/2)", false, 0).value, 1);
  assert.equal(evaluateCasio("2(3+4)", true, 0).value, 14);
  assert.equal(evaluateCasio("5C2", true, 0).value, 10);
  assert.equal(evaluateCasio("5P2", true, 0).value, 20);
  assert.equal(evaluateCasio("∛27 + 2³", true, 0).value, 11);
  assert.equal(evaluateCasio("Ans×2", true, 7).value, 14);
});

test("evaluateCasio supports variable x and rejects missing vars", () => {
  assert.equal(evaluateCasio("x²-3x+2", true, 0, { x: 4 }).value, 6);
  assert.equal(evaluateCasio("2x+1", true, 0, { x: -2 }).value, -3);
  assert.throws(() => evaluateCasio("x+1", true, 0));
});

test("evaluateCasio returns exact fractions and catches domain errors", () => {
  assert.equal(evaluateCasio("1/3+1/6", true, 0).fraction, "1/2");
  assert.equal(toFractionString(0.75), "3/4");
  assert.equal(formatEngineering(12500), "12.5 × 10^3");
  assert.throws(() => evaluateCasio("1/0", true, 0));
  assert.throws(() => evaluateCasio("√(-4)", true, 0));
});

test("generateFunctionTable builds bounded x and f(x) rows", () => {
  const rows = generateFunctionTable("x^2+1", 0, 3, 1, true);
  assert.deepEqual(rows, [
    { x: 0, fx: "1" },
    { x: 1, fx: "2" },
    { x: 2, fx: "5" },
    { x: 3, fx: "10" },
  ]);
  const capped = generateFunctionTable("x", 0, 100, 1, true);
  assert.equal(capped.length, 41);
});

test("computeStats and convertBaseN return accurate values", () => {
  const st = computeStats([2, 4, 4, 4, 5, 5, 7, 9]);
  assert.equal(st.n, 8);
  assert.equal(st.sum, 40);
  assert.equal(st.mean, 5);
  assert.equal(st.popStd, 2);
  assert.equal(st.min, 2);
  assert.equal(st.max, 9);

  assert.deepEqual(convertBaseN("255", 10), {
    dec: "255",
    hex: "FF",
    bin: "11111111",
    oct: "377",
  });
  assert.deepEqual(convertBaseN("1A", 16), {
    dec: "26",
    hex: "1A",
    bin: "11010",
    oct: "32",
  });
  assert.throws(() => convertBaseN("102", 2));
});

test("exprToLatex formats common Casio expressions for KaTeX", () => {
  assert.equal(exprToLatex("√(2)+1/3"), "\\sqrt{2}+\\frac{1}{3}");
  assert.equal(exprToLatex("sin(30)×π"), "\\sin(30)\\times \\pi ");
  assert.equal(exprToLatex("x²+∛27"), "x^2+\\sqrt[3]{27}");
});

test("equationSolver solves quadratic, cubic, and 2x2/3x3 systems", () => {
  assert.deepEqual(solvePolynomial([1, -5, 6]), ["x1 = 3", "x2 = 2"]);
  assert.deepEqual(solvePolynomial([1, -2, 1]), ["x (kép) = 1"]);
  const cubic = solvePolynomial([1, -6, 11, -6]);
  assert.equal(cubic.length, 3);
  assert.ok(cubic.includes("x1 = 1") || cubic.includes("x1 = 2") || cubic.includes("x1 = 3"));
  assert.deepEqual(
    solveLinearSystem([
      [2, 1, 5],
      [1, -1, 1],
    ]),
    ["x = 2", "y = 1"]
  );
});

test("mathjs calculus helpers: derivative, integral, solve, gcd, lcm", () => {
  assert.equal(evaluateCasio("gcd(12,18)+lcm(4,6)", true, 0).value, 18);
  assert.ok(Math.abs(numericalDerivative("x^3", 2, true) - 12) < 1e-6);
  assert.ok(Math.abs(numericalIntegral("x^2", 0, 3, true) - 9) < 1e-6);
  assert.ok(Math.abs(solveEquationNumeric("x^2 - 2 = 0", 1, true) - Math.SQRT2) < 1e-6);
});
