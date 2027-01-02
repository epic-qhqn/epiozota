"use client";

import katex from "katex";
import { CheckCircle2, Delete, FlaskConical, X } from "lucide-react";
import React, { useMemo, useState } from "react";
import { balanceChemicalEquation } from "@/lib/tools/chemBalancer";

interface FormulaKey {
  label: string;
  latex: string;
  highlight?: boolean;
}

const TABS: { id: string; label: string; keys: FormulaKey[] }[] = [
  {
    id: "basic",
    label: "123 Toán",
    keys: [
      { label: "x", latex: "x" },
      { label: "y", latex: "y" },
      { label: "z", latex: "z" },
      { label: "π", latex: "\\pi " },
      { label: "7", latex: "7" },
      { label: "8", latex: "8" },
      { label: "9", latex: "9" },
      { label: "×", latex: "\\times " },
      { label: "□²", latex: "x^{2}", highlight: true },
      { label: "□ⁿ", latex: "x^{n}", highlight: true },
      { label: "√", latex: "\\sqrt{x}", highlight: true },
      { label: "e", latex: "e" },
      { label: "4", latex: "4" },
      { label: "5", latex: "5" },
      { label: "6", latex: "6" },
      { label: "÷", latex: "\\div " },
      { label: "<", latex: "<" },
      { label: ">", latex: ">" },
      { label: "a/b", latex: "\\frac{a}{b}", highlight: true },
      { label: "|x|", latex: "|x|" },
      { label: "1", latex: "1" },
      { label: "2", latex: "2" },
      { label: "3", latex: "3" },
      { label: "+", latex: "+" },
      { label: "(", latex: "(" },
      { label: ")", latex: ")" },
      { label: "ⁿ√", latex: "\\sqrt[n]{x}", highlight: true },
      { label: "±", latex: "\\pm " },
      { label: "0", latex: "0" },
      { label: ".", latex: "." },
      { label: "=", latex: "=" },
      { label: "-", latex: "-" },
    ],
  },
  {
    id: "func",
    label: "f(x) Giải tích",
    keys: [
      { label: "sin", latex: "\\sin(x)" },
      { label: "cos", latex: "\\cos(x)" },
      { label: "tan", latex: "\\tan(x)" },
      { label: "%", latex: "\\%" },
      { label: "!", latex: "!" },
      { label: "°", latex: "^\\circ " },
      { label: "sin⁻¹", latex: "\\arcsin(x)" },
      { label: "cos⁻¹", latex: "\\arccos(x)" },
      { label: "tan⁻¹", latex: "\\arctan(x)" },
      { label: "{ }", latex: "\\{x\\}" },
      { label: "≤", latex: "\\le " },
      { label: "≥", latex: "\\ge " },
      { label: "ln", latex: "\\ln(x)" },
      { label: "log₁₀", latex: "\\log_{10}(x)" },
      { label: "logₐ", latex: "\\log_{a}(x)", highlight: true },
      { label: "d/dx", latex: "\\frac{d}{dx}", highlight: true },
      { label: "∫", latex: "\\int_{a}^{b} f(x)\\,dx", highlight: true },
      { label: "i", latex: "i" },
      { label: "eˣ", latex: "e^{x}" },
      { label: "10ˣ", latex: "10^{x}" },
      { label: "lim", latex: "\\lim_{x \\to 0} ", highlight: true },
      { label: "Σ", latex: "\\sum_{i=1}^{n} ", highlight: true },
      { label: "Π", latex: "\\prod_{i=1}^{n} " },
      { label: "→", latex: "\\to " },
    ],
  },
  {
    id: "logic",
    label: "#&¬ Tập hợp & Hình",
    keys: [
      { label: "∞", latex: "\\infty " },
      { label: "≈", latex: "\\approx " },
      { label: "≠", latex: "\\neq " },
      { label: "∧", latex: "\\wedge " },
      { label: "∨", latex: "\\vee " },
      { label: "¬", latex: "\\neg " },
      { label: "∥", latex: "\\parallel " },
      { label: "⊥", latex: "\\perp " },
      { label: "∈", latex: "\\in " },
      { label: "⊂", latex: "\\subset " },
      { label: "⊆", latex: "\\subseteq " },
      { label: "∠", latex: "\\angle " },
      { label: "△", latex: "\\triangle " },
      { label: "∪", latex: "\\cup " },
      { label: "∩", latex: "\\cap " },
      { label: "∅", latex: "\\emptyset " },
      { label: "∀", latex: "\\forall " },
      { label: "∃", latex: "\\exists " },
      { label: "⇒", latex: "\\Rightarrow " },
      { label: "⇔", latex: "\\Leftrightarrow " },
      { label: "⃗AB", latex: "\\vec{AB}", highlight: true },
      { label: "⌈x⌉", latex: "\\lceil x \\rceil" },
      { label: "⌊x⌋", latex: "\\lfloor x \\rfloor" },
      { label: "Matrix", latex: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", highlight: true },
      { label: "Hệ PT", latex: "\\begin{cases} x + y = 1 \\\\ x - y = 0 \\end{cases}", highlight: true },
      { label: "ℕ", latex: "\\mathbb{N}" },
      { label: "ℤ", latex: "\\mathbb{Z}" },
      { label: "ℝ", latex: "\\mathbb{R}" },
    ],
  },
  {
    id: "physics",
    label: "Vật lí",
    keys: [
      { label: "⃗v", latex: "\\vec{v}", highlight: true },
      { label: "⃗F", latex: "\\vec{F}", highlight: true },
      { label: "⃗E", latex: "\\vec{E}" },
      { label: "⃗B", latex: "\\vec{B}" },
      { label: "Δ", latex: "\\Delta " },
      { label: "Ω", latex: "\\Omega " },
      { label: "μ", latex: "\\mu " },
      { label: "λ", latex: "\\lambda " },
      { label: "ω", latex: "\\omega " },
      { label: "φ", latex: "\\varphi " },
      { label: "ρ", latex: "\\rho " },
      { label: "ε₀", latex: "\\varepsilon_{0}" },
      { label: "m/s²", latex: "\\mathrm{m/s^2}" },
      { label: "kg·m/s", latex: "\\mathrm{kg\\cdot m/s}" },
      { label: "W/m²", latex: "\\mathrm{W/m^2}" },
      { label: "°C", latex: "^\\circ\\mathrm{C}" },
      { label: "ħ", latex: "\\hbar " },
      { label: "α", latex: "\\alpha " },
      { label: "β", latex: "\\beta " },
      { label: "γ", latex: "\\gamma " },
      { label: "π", latex: "\\pi " },
      { label: "±", latex: "\\pm " },
      { label: "×10ⁿ", latex: "\\times 10^{n}" },
      { label: "∑F", latex: "\\sum \\vec{F} = m\\vec{a}", highlight: true },
    ],
  },
  {
    id: "chem",
    label: "⚗ Hóa học",
    keys: [],
  },
  {
    id: "other",
    label: "Sinh · Địa · Tin",
    keys: [
      { label: "♀", latex: "\\text{♀}" },
      { label: "♂", latex: "\\text{♂}" },
      { label: "×", latex: "\\times " },
      { label: "F₁", latex: "F_{1}" },
      { label: "F₂", latex: "F_{2}" },
      { label: "Aa", latex: "\\mathrm{Aa}" },
      { label: "AA", latex: "\\mathrm{AA}" },
      { label: "aa", latex: "\\mathrm{aa}" },
      { label: "‰", latex: "\\text{‰}" },
      { label: "km²", latex: "\\mathrm{km^2}" },
      { label: "°N", latex: "^\\circ\\mathrm{N}" },
      { label: "°E", latex: "^\\circ\\mathrm{E}" },
      { label: "°S", latex: "^\\circ\\mathrm{S}" },
      { label: "°W", latex: "^\\circ\\mathrm{W}" },
      { label: "⊕", latex: "\\oplus " },
      { label: "←", latex: "\\leftarrow " },
      { label: "O(n)", latex: "O(n)", highlight: true },
      { label: "O(n²)", latex: "O(n^2)", highlight: true },
      { label: "O(nlogn)", latex: "O(n\\log n)", highlight: true },
      { label: "2ⁿ", latex: "2^{n}" },
      { label: "∧ AND", latex: "\\wedge " },
      { label: "∨ OR", latex: "\\vee " },
      { label: "¬ NOT", latex: "\\neg " },
      { label: "mod", latex: "\\bmod " },
    ],
  },
  {
    id: "alpha",
    label: "A Chữ cái",
    keys: "abcdefghijklmnopqrstuvwxyz".split("").map((ch) => ({ label: ch, latex: ch })),
  },
];

const CHEM_SAMPLES = [
  { label: "H2 + O2", eq: "H2 + O2 = H2O" },
  { label: "Đốt CH4", eq: "CH4 + O2 = CO2 + H2O" },
  { label: "KMnO4 + HCl", eq: "KMnO4 + HCl = KCl + MnCl2 + H2O + Cl2" },
  { label: "Cu + HNO3", eq: "Cu + HNO3 = Cu(NO3)2 + NO + H2O" },
  { label: "Gỉ sắt", eq: "Fe + O2 = Fe2O3" },
];

export function MathFormulaModal({
  initialValue = "\\frac{a}{b}",
  onClose,
  onInsert,
}: {
  initialValue?: string;
  onClose: () => void;
  onInsert: (latex: string) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const [tab, setTab] = useState("basic");
  const [upper, setUpper] = useState(false);

  // Chemistry equation balancer state (inspired by MolDraw screenshot)
  const [chemInput, setChemInput] = useState("KMnO4 + HCl = KCl + MnCl2 + H2O + Cl2");
  const balanced = useMemo(() => balanceChemicalEquation(chemInput), [chemInput]);

  const activeTab = TABS.find((t) => t.id === tab) || TABS[0];

  const previewHtml = useMemo(() => {
    const trimmed = tab === "chem" ? (balanced.ok ? balanced.latex : "") : value.trim();
    if (!trimmed) return "";
    try {
      return katex.renderToString(trimmed, {
        throwOnError: false,
        displayMode: true,
        strict: "ignore",
      });
    } catch {
      return "";
    }
  }, [value, tab, balanced]);

  const appendKey = (latex: string) => {
    const out = tab === "alpha" && upper ? latex.toUpperCase() : latex;
    setValue((prev) => prev + out);
  };

  return (
    <div role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] rounded-3xl bg-azota-card border border-azota-border shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-azota-borderSubtle">
          <h3 className="text-base font-bold text-azota-text">
            Soạn thảo công thức &amp; Cân bằng phương trình
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-azota-muted hover:text-azota-text hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Live KaTeX Preview Box */}
          <div className="min-h-[82px] rounded-2xl bg-azota-canvas border-2 border-azota-purple/80 px-4 py-3 flex items-center justify-center overflow-x-auto">
            {previewHtml ? (
              <div className="text-azota-text text-lg" dangerouslySetInnerHTML={{ __html: previewHtml }} />
            ) : (
              <span className="text-xs text-azota-muted">Xem trước công thức sẽ hiện ở đây...</span>
            )}
          </div>

          {/* Tab selector */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  tab === t.id
                    ? "bg-azota-purple text-white shadow-sm"
                    : "bg-azota-canvas text-azota-muted hover:text-azota-text border border-azota-borderSubtle"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "chem" ? (
            <div className="rounded-2xl bg-azota-canvas border border-azota-borderSubtle p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <FlaskConical className="w-4 h-4" />
                <span>Cân bằng phương trình hóa học tự động</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  value={chemInput}
                  onChange={(e) => setChemInput(e.target.value)}
                  placeholder="VD: KMnO4 + HCl = KCl + MnCl2 + H2O + Cl2"
                  className="flex-1 min-w-[240px] h-10 rounded-xl bg-azota-card border border-azota-border px-3.5 text-sm font-mono text-azota-text focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => setChemInput("")}
                  className="h-10 px-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-muted hover:text-azota-text"
                >
                  Xóa
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CHEM_SAMPLES.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setChemInput(s.eq)}
                    className="px-2.5 py-1 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-borderSubtle text-[11px] text-azota-text"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {balanced.ok ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-sm font-bold text-emerald-700 dark:text-emerald-200">
                    {balanced.plain}
                  </div>
                  <div className="rounded-xl border border-azota-borderSubtle overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-azota-card text-azota-muted">
                        <tr>
                          <th className="text-left px-3 py-2">Nguyên tố</th>
                          <th className="text-center px-3 py-2">Vế trái</th>
                          <th className="text-center px-3 py-2">Vế phải</th>
                          <th className="text-center px-3 py-2 w-12"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-azota-borderSubtle">
                        {balanced.checks.map((ch) => (
                          <tr key={ch.element}>
                            <td className="px-3 py-1.5 font-semibold text-azota-text">{ch.element}</td>
                            <td className="px-3 py-1.5 text-center text-azota-text">{ch.left}</td>
                            <td className="px-3 py-1.5 text-center text-azota-text">{ch.right}</td>
                            <td className="px-3 py-1.5 text-center">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 inline" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {balanced.error}
                </div>
              )}

              {/* Quick chemistry symbols */}
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-azota-borderSubtle">
                {[
                  { l: "→", t: " \\rightarrow " },
                  { l: "⇌", t: " \\rightleftharpoons " },
                  { l: "↑", t: " \\uparrow " },
                  { l: "↓", t: " \\downarrow " },
                  { l: "t°", t: " \\xrightarrow{t^\\circ} " },
                  { l: "xt", t: " \\xrightarrow{\\text{xt}} " },
                  { l: "H⁺", t: "\\mathrm{H^+}" },
                  { l: "OH⁻", t: "\\mathrm{OH^-}" },
                  { l: "Fe³⁺", t: "\\mathrm{Fe^{3+}}" },
                  { l: "SO₄²⁻", t: "\\mathrm{SO_4^{2-}}" },
                ].map((k) => (
                  <button
                    key={k.l}
                    type="button"
                    onClick={() => {
                      setTab("basic");
                      setValue((prev) => prev + k.t);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-borderSubtle text-xs text-purple-700 dark:text-purple-200"
                  >
                    {k.l}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Raw LaTeX input */}
              <div className="flex items-center gap-2">
                <input
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Gõ trực tiếp LaTeX, VD: \frac{1}{2} + \sqrt{x}"
                  className="flex-1 h-10 rounded-xl bg-azota-canvas border border-azota-border px-3.5 text-sm font-mono text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                />
                <button
                  type="button"
                  onClick={() => setValue((v) => v.slice(0, -1))}
                  className="h-10 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-700 dark:text-rose-300"
                  title="Xóa 1 ký tự"
                >
                  <Delete className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setValue("")}
                  className="h-10 px-3 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs text-azota-muted"
                >
                  Xóa
                </button>
              </div>

              {/* Scientific keypad */}
              <div className="rounded-2xl bg-azota-canvas border border-azota-borderSubtle p-3">
                <div className={`grid gap-2 ${tab === "basic" ? "grid-cols-8" : "grid-cols-6"}`}>
                  {activeTab.keys.map((k) => {
                    const display = tab === "alpha" && upper ? k.label.toUpperCase() : k.label;
                    return (
                      <button
                        key={`${tab}-${k.label}`}
                        type="button"
                        onClick={() => appendKey(k.latex)}
                        className={`h-10 rounded-xl border text-sm font-medium transition active:scale-95 ${
                          k.highlight
                            ? "bg-azota-purple/15 border-azota-purple/40 text-purple-700 dark:text-purple-200 hover:bg-azota-purple/25"
                            : "bg-azota-card border-azota-borderSubtle text-slate-100 hover:bg-azota-cardHover hover:border-azota-border"
                        }`}
                      >
                        {display}
                      </button>
                    );
                  })}
                  {tab === "alpha" && (
                    <button
                      type="button"
                      onClick={() => setUpper((u) => !u)}
                      className={`h-10 col-span-2 rounded-xl border text-xs font-semibold transition ${
                        upper
                          ? "bg-azota-purple text-white border-azota-purple"
                          : "bg-azota-card border-azota-borderSubtle text-azota-muted hover:bg-azota-cardHover"
                      }`}
                    >
                      {upper ? "Chữ HOA" : "Chữ thường"}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-azota-borderSubtle flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-sm font-medium text-azota-text"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => {
              if (tab === "chem") {
                if (balanced.ok) onInsert(balanced.latex);
              } else if (value.trim()) {
                onInsert(value.trim());
              }
            }}
            className="h-10 px-6 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white shadow-glowPurple"
          >
            {tab === "chem" ? "Chèn PT đã cân bằng" : "Chèn"}
          </button>
        </div>
      </div>
    </div>
  );
}
