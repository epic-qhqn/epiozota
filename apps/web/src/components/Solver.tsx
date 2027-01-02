"use client";
import { useState } from "react";
import { solvePoly, solveSystem } from "@/lib/solve";

const MODES = [
  { name: "Phương trình bậc 2", rows: 1, labels: ["a", "b", "c"] },
  { name: "Phương trình bậc 3", rows: 1, labels: ["a", "b", "c", "d"] },
  { name: "Hệ 2 ẩn", rows: 2, labels: ["x", "y", "="] },
  { name: "Hệ 3 ẩn", rows: 3, labels: ["x", "y", "z", "="] },
];

export function Solver() {
  const [mode, setMode] = useState(0);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [out, setOut] = useState<string[]>([]);
  const m = MODES[mode];
  const run = () => {
    const rows = Array.from({ length: m.rows }, (_, r) =>
      m.labels.map((_, c) => {
        const s = (vals[`${r}-${c}`] ?? "").trim().replace(",", ".");
        return s === "" ? NaN : Number(s);
      }));
    setOut(m.rows === 1 ? solvePoly(rows[0]) : solveSystem(rows));
  };
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-semibold">Giải phương trình</summary>
      <select aria-label="Dạng phương trình" value={mode}
        onChange={(e) => { setMode(Number(e.target.value)); setVals({}); setOut([]); }}
        className="my-2 rounded-lg border border-azota-border bg-azota-card p-1">
        {MODES.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}
      </select>
      {Array.from({ length: m.rows }, (_, r) => (
        <div key={r} className="flex gap-1 mb-1">
          {m.labels.map((l, c) => (
            <input key={l} aria-label={`Hàng ${r + 1}, ${l}`} placeholder={l} value={vals[`${r}-${c}`] ?? ""}
              onChange={(e) => setVals({ ...vals, [`${r}-${c}`]: e.target.value })}
              className="w-16 rounded border border-azota-border bg-azota-card p-1" />
          ))}
        </div>
      ))}
      <button onClick={run} className="rounded-lg bg-azota-blue text-white px-4 py-1">Giải</button>
      <div aria-live="polite">{out.map((x) => <div key={x}>{x}</div>)}</div>
    </details>
  );
}
