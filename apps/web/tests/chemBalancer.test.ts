import test from "node:test";
import assert from "node:assert/strict";
import { balanceChemicalEquation } from "../src/lib/tools/chemBalancer.ts";

test("balances KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O", () => {
  const res = balanceChemicalEquation("KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O");
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.left.map((x) => x.coeff),
    [2, 16]
  );
  assert.deepEqual(
    res.right.map((x) => x.coeff),
    [2, 2, 5, 8]
  );
  assert.ok(res.checks.every((c) => c.ok));
});

test("balances Cu + HNO3 -> Cu(NO3)2 + NO + H2O", () => {
  const res = balanceChemicalEquation("Cu + HNO3 -> Cu(NO3)2 + NO + H2O");
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.left.map((x) => x.coeff),
    [3, 8]
  );
  assert.deepEqual(
    res.right.map((x) => x.coeff),
    [3, 2, 4]
  );
});

test("balances Fe + O2 -> Fe3O4", () => {
  const res = balanceChemicalEquation("Fe + O2 -> Fe3O4");
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.left.map((x) => x.coeff),
    [3, 2]
  );
  assert.deepEqual(
    res.right.map((x) => x.coeff),
    [1]
  );
});

test("balances CH4 + O2 -> CO2 + H2O", () => {
  const res = balanceChemicalEquation("CH4 + O2 -> CO2 + H2O");
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.left.map((x) => x.coeff),
    [1, 2]
  );
  assert.deepEqual(
    res.right.map((x) => x.coeff),
    [1, 2]
  );
});

test("returns ok=false for invalid equation input", () => {
  const res1 = balanceChemicalEquation("");
  assert.equal(res1.ok, false);
  const res2 = balanceChemicalEquation("H2 + O2");
  assert.equal(res2.ok, false);
});
