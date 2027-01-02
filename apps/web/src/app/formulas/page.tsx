"use client";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import katex from "katex";
import { SUBJECTS } from "@/lib/formulas";

const tex = (s: string) =>
  s.split("$").map((p, i) => (i % 2 ? katex.renderToString(p, { throwOnError: false, strict: false }) : p)).join("");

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
