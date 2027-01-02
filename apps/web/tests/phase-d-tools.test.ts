import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { convertUnit, formatConvertedValue } from "../src/lib/tools/unitConverter.ts";

describe("Phase D: STEM unit converter", () => {
  it("converts linear units accurately", () => {
    assert.equal(formatConvertedValue(convertUnit("length", 1000, "m", "km")), "1");
    assert.equal(formatConvertedValue(convertUnit("speed", 36, "km/h", "m/s")), "10");
    assert.equal(formatConvertedValue(convertUnit("pressure", 1, "atm", "mmHg")), "760");
    assert.ok(Math.abs(convertUnit("angle", 180, "deg", "rad") - Math.PI) < 1e-9);
  });

  it("converts non-linear temperature units accurately", () => {
    assert.equal(formatConvertedValue(convertUnit("temperature", 0, "C", "K")), "273.15");
    assert.equal(formatConvertedValue(convertUnit("temperature", 100, "C", "F")), "212");
    assert.equal(formatConvertedValue(convertUnit("temperature", 32, "F", "C")), "0");
  });
});
