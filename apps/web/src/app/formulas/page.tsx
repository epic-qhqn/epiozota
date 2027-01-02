"use client";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Calculator } from "@/components/Calculator";
import katex from "katex";
import { balance } from "@/lib/calc";
import { SUBJECTS } from "@/lib/formulas";
import { ELEMENTS } from "@/lib/elements";

const tex = (s: string) =>
  s.split("$").map((p, i) => (i % 2 ? katex.renderToString(p, { throwOnError: false, strict: false }) : p)).join("");

function Balancer() {
  const [eq, setEq] = useState("KMnO4 + HCl = KCl + MnCl2 + H2O + Cl2");
  const [out, setOut] = useState("");
  const run = () => { try { setOut(balance(eq)); } catch (e) { setOut((e as Error).message); } };
  return (
    <section>
      <h2 className="font-bold mb-2">Cân bằng phương trình</h2>
      <input aria-label="Phương trình" value={eq} onChange={(e) => setEq(e.target.value)}
        className="w-full rounded-lg border border-azota-border bg-azota-card p-2" />
      <p className="text-xs text-azota-muted my-1">Đặt dấu cách quanh dấu +. Ion viết dạng Fe^2+ hoặc MnO4^-.</p>
      <button onClick={run} className="rounded-lg bg-azota-blue text-white px-4 py-2 text-sm">Cân bằng</button>
      <p className="mt-2 font-semibold" aria-live="polite">{out}</p>
    </section>
  );
}

function PeriodicTable() {
  const [sel, setSel] = useState(0);
  const pos = (z: number): [number, number] => {
    if (z >= 57 && z <= 71) return [8, z - 54];
    if (z >= 89 && z <= 103) return [9, z - 86];
    const starts = [1, 3, 11, 19, 37, 55, 87];
    const p = starts.filter((s) => s <= z).length;
    let g = z - starts[p - 1] + 1;
    if (p === 1 && z === 2) g = 18;
    if ((p === 2 || p === 3) && g > 2) g += 10;
    if (p >= 6 && g > 17) g -= 14;
    return [p, g];
  };
  const [s, m] = ELEMENTS[sel];
  return (
    <section>
      <h2 className="font-bold mb-2">Bảng tuần hoàn</h2>
      <p className="mb-2">Số hiệu {sel + 1}, {s}, nguyên tử khối {m}</p>
      <div className="overflow-x-auto">
        <div className="grid gap-0.5 min-w-[720px]" style={{ gridTemplateColumns: "repeat(18,1fr)" }}>
          {ELEMENTS.map(([sym], i) => (
            <button key={sym} onClick={() => setSel(i)} style={{ gridRow: pos(i + 1)[0], gridColumn: pos(i + 1)[1] }}
              className={`rounded border border-azota-border py-1 text-xs ${i === sel ? "bg-azota-blue text-white" : "bg-azota-card"}`}>
              <span className="block text-[10px] opacity-70">{i + 1}</span>{sym}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function FormulasPage() {
  const [id, setId] = useState(SUBJECTS[0].id);
  const sub = SUBJECTS.find((x) => x.id === id)!;
  return (
    <AppShell>
      <main className="p-6 max-w-4xl w-full mx-auto space-y-8">
        <h1 className="text-2xl font-bold">Công thức và công cụ</h1>
        <nav className="flex flex-wrap gap-2">
          {SUBJECTS.map((x) => (
            <button key={x.id} onClick={() => setId(x.id)}
              className={`rounded-lg px-4 py-2 text-sm ${x.id === id ? "bg-azota-blue text-white" : "bg-azota-pill"}`}>
              {x.name}
            </button>
          ))}
        </nav>
        {id === "toan" && (
          <>
            <section>
              <h2 className="font-bold mb-2">Máy giả lập của Lytus (mở trang ngoài)</h2>
              <div className="flex flex-wrap gap-2">
                {[["fx-880BTG Plus", "880btg-plus"], ["fx-880BTG", "880btg"], ["Flexio FX799VN", "799vn"]].map(([name, slug]) => (
                  <a key={slug} href={`https://maytinhcasiocu.com/may-tinh-casio-online/${slug}`} target="_blank" rel="noopener noreferrer"
                    className="rounded-lg border border-azota-border bg-azota-card px-4 py-2 text-sm">
                    {name}
                  </a>
                ))}
              </div>
            </section>
            <Calculator />
          </>
        )}
        {id === "hoa" && <><Balancer /><PeriodicTable /></>}
        <section className="space-y-4">
          {sub.groups.map(([title, items]) => (
            <div key={title}>
              <h2 className="font-bold mb-1">{title}</h2>
              {items.map((f) => (
                <div key={f} className="py-1 border-b border-azota-borderSubtle overflow-x-auto">
                  <span dangerouslySetInnerHTML={{ __html: tex(f) }} />
                </div>
              ))}
            </div>
          ))}
        </section>
      </main>
    </AppShell>
  );
}
