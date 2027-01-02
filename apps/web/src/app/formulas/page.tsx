"use client";

import katex from "katex";
import {
  ExternalLink,
  FlaskConical,
  History,
  ImagePlus,
  Keyboard,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  CasioCalculator,
  type CalcHistoryEntry,
} from "@/components/tools/CasioCalculator";
import { CasioFrame } from "@/components/tools/CasioFrame";
import {
  CALC_MODELS,
  CALC_SKIN_THEMES,
  DEFAULT_EMU_MODELS,
  LOCKED_CALC_MODELS,
  normalizeModelId,
  type CalcModelId,
} from "@/components/tools/casioThemes";
import { balanceChemicalEquation } from "@/lib/tools/chemBalancer";
import { FORMULA_SUBJECTS, PERIODIC_ELEMENTS } from "@/lib/tools/formulasData";

const MODEL_KEY = "epiozota-calc-model";
const THEME_KEY = "epiozota-calc-theme";
const IMAGE_KEY = "epiozota-calc-image";
const SOUND_KEY = "epiozota-calc-sound";

function renderMathText(s: string): string {
  return s
    .split("$")
    .map((part, i) =>
      i % 2 ? katex.renderToString(part, { throwOnError: false, strict: false }) : part
    )
    .join("");
}

function ChemBalancerPanel() {
  const [eq, setEq] = useState("KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O");
  const [result, setResult] = useState("");
  const [isError, setIsError] = useState(false);

  const run = () => {
    const res = balanceChemicalEquation(eq);
    if (res.ok) {
      setIsError(false);
      setResult(res.plain);
    } else {
      setIsError(true);
      setResult(res.error || "Không cân bằng được phương trình.");
    }
  };

  return (
    <section className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card space-y-3">
      <div className="flex items-center gap-2 text-sm font-bold text-azota-text">
        <FlaskConical className="w-4 h-4 text-azota-purple" />
        <span>Cân bằng phương trình hóa học (BigInt chính xác tuyệt đối)</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          aria-label="Phương trình hóa học"
          value={eq}
          onChange={(e) => setEq(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && run()}
          className="flex-1 h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-purple"
        />
        <button
          type="button"
          onClick={run}
          className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold shrink-0 transition"
          style={{ color: "#ffffff" }}
        >
          Cân bằng
        </button>
      </div>
      <p className="text-[11px] text-azota-muted">
        Hỗ trợ dấu ngoặc phức tạp (VD: Ca(OH)2, Fe2(SO4)3). Dùng dấu -&gt; hoặc = để tách 2 vế.
      </p>
      {result && (
        <div
          aria-live="polite"
          className={`rounded-xl border px-3.5 py-2.5 text-sm font-semibold font-mono ${
            isError
              ? "bg-rose-500/10 border-rose-500/30 text-rose-500"
              : "bg-emerald-500/10 border-emerald-500/30 text-emerald-500"
          }`}
        >
          {result}
        </div>
      )}
    </section>
  );
}

function PeriodicTablePanel() {
  const [selected, setSelected] = useState(0);

  const getGridPos = (z: number): [number, number] => {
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

  const [symbol, mass] = PERIODIC_ELEMENTS[selected];

  return (
    <section className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-azota-text">Bảng tuần hoàn 118 nguyên tố</h2>
        <div className="text-xs font-semibold text-azota-purple">
          Z = {selected + 1} · {symbol} · M = {mass}
        </div>
      </div>
      <div className="overflow-x-auto pb-1">
        <div
          className="grid gap-1 min-w-[760px]"
          style={{ gridTemplateColumns: "repeat(18, 1fr)" }}
        >
          {PERIODIC_ELEMENTS.map(([sym], idx) => {
            const [row, col] = getGridPos(idx + 1);
            const active = idx === selected;
            return (
              <button
                key={sym}
                type="button"
                onClick={() => setSelected(idx)}
                style={{
                  gridRow: row,
                  gridColumn: col,
                  ...(active ? { color: "#ffffff" } : {}),
                }}
                className={`rounded-lg border py-1 text-[11px] font-semibold transition ${
                  active
                    ? "bg-azota-purple border-azota-purple shadow"
                    : "bg-azota-canvas border-azota-borderSubtle text-azota-text hover:border-azota-purple"
                }`}
              >
                <span className="block text-[9px] opacity-65 leading-none">{idx + 1}</span>
                <span>{sym}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function FormulasPage() {
  const [subjectId, setSubjectId] = useState(FORMULA_SUBJECTS[0].id);
  const [primaryModel, setPrimaryModel] = useState<CalcModelId>("580vnx");
  const [secondaryModel, setSecondaryModel] = useState<CalcModelId>("570vn");
  const [emuModels, setEmuModels] = useState<Partial<Record<CalcModelId, string | null>>>({
    ...DEFAULT_EMU_MODELS,
  });
  const [primaryResetNonce, setPrimaryResetNonce] = useState(0);
  const [secondaryResetNonce, setSecondaryResetNonce] = useState(0);
  const [showSecond, setShowSecond] = useState(false);
  const [themeId, setThemeId] = useState("original");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [skinImage, setSkinImage] = useState("");
  const [skinNote, setSkinNote] = useState("");
  const [history, setHistory] = useState<CalcHistoryEntry[]>([]);
  const [externalExpr, setExternalExpr] = useState<{ expr: string; nonce: number } | null>(null);

  const current = FORMULA_SUBJECTS.find((s) => s.id === subjectId) || FORMULA_SUBJECTS[0];

  useEffect(() => {
    try {
      const m = localStorage.getItem(MODEL_KEY);
      if (m) setPrimaryModel(normalizeModelId(m));
      const t = localStorage.getItem(THEME_KEY);
      if (t && CALC_SKIN_THEMES.some((x) => x.id === t)) setThemeId(t);
      const img = localStorage.getItem(IMAGE_KEY);
      if (img) setSkinImage(img);
      const s = localStorage.getItem(SOUND_KEY);
      if (s === "0") setSoundEnabled(false);
    } catch {}
    fetch("/api/calc-emu/models")
      .then((r) => r.json())
      .then((d) => {
        if (d?.models) {
          setEmuModels((prev) => ({
            ...prev,
            ...(d.models["580vnx"] ? { "580vnx": d.models["580vnx"] } : {}),
            ...(d.models["570vn"] ? { "570vn": d.models["570vn"] } : {}),
          }));
        }
      })
      .catch(() => {});
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const changeModel = (m: CalcModelId) => {
    setPrimaryModel(m);
    try {
      localStorage.setItem(MODEL_KEY, m);
    } catch {}
  };

  const changeTheme = (t: string) => {
    setThemeId(t);
    setSkinImage("");
    setSkinNote("");
    try {
      localStorage.setItem(THEME_KEY, t);
      localStorage.removeItem(IMAGE_KEY);
    } catch {}
  };

  const handleUploadImage = (file?: File) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      setSkinNote("Ảnh cần nhỏ hơn 1.5 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setSkinImage(dataUrl);
      setSkinNote("");
      try {
        localStorage.setItem(IMAGE_KEY, dataUrl);
      } catch {}
    };
    reader.readAsDataURL(file);
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem("epiozota-calc-history");
    } catch {}
  };

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-azota-text">Công thức &amp; Máy tính Casio</h1>
            <p className="text-xs text-azota-muted mt-0.5">
              Giả lập 2 dòng máy tính ROM thật (fx-580VN X, fx-570VN PLUS), sổ tay công thức đa môn và công cụ Hóa học.
            </p>
          </div>
          <nav className="flex flex-wrap gap-2">
            {FORMULA_SUBJECTS.map((s) => {
              const active = s.id === subjectId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSubjectId(s.id)}
                  className={`h-8 px-4 rounded-full text-xs font-semibold border transition ${
                    active
                      ? "bg-azota-purple border-azota-purple shadow-sm"
                      : "bg-azota-card border-azota-border text-azota-muted hover:text-azota-text"
                  }`}
                  style={active ? { color: "#ffffff" } : undefined}
                >
                  {s.name}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Math tab: Authentic 3-column layout matching maytinhcasiocu.com */}
        {subjectId === "toan" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 xl:grid-cols-[270px_1fr_230px] gap-6 items-start">
              {/* Left panel: model selector + add side-by-side + History card */}
              <div className="space-y-3">
                {/* Pill model selector */}
                <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-azota-card border border-azota-border p-1.5 shadow-card">
                  {CALC_MODELS.map((m) => {
                    const active = primaryModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => changeModel(m.id)}
                        className={`relative h-8 px-3 rounded-full text-xs font-extrabold transition ${
                          active
                            ? "bg-azota-purple shadow"
                            : "text-azota-text hover:bg-azota-pill"
                        }`}
                        style={active ? { color: "#ffffff" } : undefined}
                      >
                        {m.hot && (
                          <span
                            className="absolute -top-2 right-0.5 px-1 rounded bg-orange-500 text-[8px] font-black leading-tight"
                            style={{ color: "#ffffff" }}
                          >
                            HOT
                          </span>
                        )}
                        {m.shortLabel}
                      </button>
                    );
                  })}
                  {LOCKED_CALC_MODELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled
                      title={m.reason}
                      className="h-8 px-3 rounded-full text-xs font-extrabold inline-flex items-center gap-1 text-azota-muted opacity-55 cursor-not-allowed"
                    >
                      <Lock className="w-3 h-3" />
                      <span>{m.shortLabel}</span>
                    </button>
                  ))}
                </div>

                {/* Add side-by-side calculator */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowSecond((v) => !v)}
                    className="h-9 px-3.5 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center gap-1.5 shadow-card transition"
                  >
                    <Plus className="w-3.5 h-3.5 text-azota-purple" />
                    <span>{showSecond ? "Ẩn máy bên cạnh" : "Thêm máy bên cạnh"}</span>
                  </button>
                </div>

                {/* Real ROM shortcut/feature guide OR fallback history card */}
                {emuModels[primaryModel] ? (
                  <section className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-azota-text">
                      <Keyboard className="w-3.5 h-3.5 text-azota-purple" />
                      <span>Phím tắt &amp; Tính năng ROM thật</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-azota-muted">
                      Đang chạy ROM gốc Casio <strong className="text-azota-text">{emuModels[primaryModel]}</strong> với đầy đủ chức năng: giải PT/hệ PT, tích phân, đạo hàm, ma trận, vectơ, thống kê, TABLE và số phức.
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 text-[10.5px] text-azota-muted pt-1">
                      <div><kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-azota-text">0-9</kbd> Nhập số</div>
                      <div><kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-azota-text">+ - * /</kbd> Phép tính</div>
                      <div><kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-azota-text">Enter</kbd> Bằng (=)</div>
                      <div><kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-azota-text">Backspace</kbd> DEL</div>
                      <div><kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-azota-text">Esc</kbd> AC</div>
                      <div><kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-azota-text">Q</kbd> SHIFT</div>
                      <div><kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-azota-text">A</kbd> ALPHA</div>
                      <div><kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-azota-text">Home</kbd> MENU/MODE</div>
                    </div>
                  </section>
                ) : (
                  <section className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-azota-text">
                        <History className="w-3.5 h-3.5 text-azota-muted" />
                        <span>Lịch sử</span>
                      </div>
                      {history.length > 0 && (
                        <button
                          type="button"
                          onClick={clearHistory}
                          className="text-azota-muted hover:text-rose-500"
                          title="Xóa lịch sử"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {history.length === 0 ? (
                      <p className="text-[11px] leading-relaxed text-azota-muted">
                        Các phép tính sau khi bấm <kbd className="px-1 rounded bg-azota-canvas border border-azota-border text-[10px]">=</kbd> sẽ hiện ở đây, lần sau bạn vào vẫn còn. Bấm vào một dòng để dùng lại.
                      </p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto space-y-1.5 pr-0.5">
                        {history.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setExternalExpr({ expr: item.expr, nonce: Date.now() })
                            }
                            className="w-full text-left rounded-lg bg-azota-canvas hover:bg-azota-pill border border-azota-borderSubtle px-2.5 py-1.5 transition"
                          >
                            <div className="text-[11px] font-mono text-azota-muted truncate">
                              {item.expr}
                            </div>
                            <div className="text-xs font-mono font-bold text-azota-text text-right">
                              = {item.result}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* Center stage: 1 or 2 authentic Casio calculators (real ROM iframe when available, React fallback otherwise) */}
              <div className="flex flex-wrap items-start justify-center gap-6">
                {emuModels[primaryModel] ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        ROM thật · {emuModels[primaryModel]} (Web-Calc-Emulator)
                      </span>
                      <button
                        type="button"
                        onClick={toggleSound}
                        title={soundEnabled ? "Tắt tiếng phím" : "Bật tiếng phím"}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-azota-card border border-azota-border text-[10px] font-semibold text-azota-muted hover:text-azota-text transition"
                      >
                        {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                        <span>Âm phím</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrimaryResetNonce((n) => n + 1)}
                        title="Khởi động lại máy tính"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-azota-card border border-azota-border text-[10px] font-semibold text-azota-muted hover:text-azota-text transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset máy</span>
                      </button>
                    </div>
                    <CasioFrame
                      emuModelId={emuModels[primaryModel]!}
                      modelLabel={`Casio ${primaryModel}`}
                      themeColor={
                        themeId === "original"
                          ? "original"
                          : CALC_SKIN_THEMES.find((t) => t.id === themeId)?.swatch || "original"
                      }
                      customImage={skinImage || null}
                      soundEnabled={soundEnabled}
                      resetNonce={primaryResetNonce}
                      width={350}
                      height={678}
                    />
                  </div>
                ) : (
                  <CasioCalculator
                    model={primaryModel}
                    themeId={themeId}
                    skinImage={skinImage}
                    soundEnabled={soundEnabled}
                    onToggleSound={toggleSound}
                    externalExpr={externalExpr}
                    onHistoryChange={setHistory}
                  />
                )}
                {showSecond && (
                  <div className="space-y-2 flex flex-col items-center">
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-azota-card border border-azota-border p-1 shadow">
                      {CALC_MODELS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSecondaryModel(m.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                            secondaryModel === m.id
                              ? "bg-azota-purple"
                              : "text-azota-muted hover:text-azota-text"
                          }`}
                          style={secondaryModel === m.id ? { color: "#ffffff" } : undefined}
                        >
                          {m.shortLabel}
                        </button>
                      ))}
                      {LOCKED_CALC_MODELS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled
                          title={m.reason}
                          className="px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 text-azota-muted opacity-55 cursor-not-allowed"
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>{m.shortLabel}</span>
                        </button>
                      ))}
                    </div>
                    {emuModels[secondaryModel] ? (
                      <div className="flex flex-col items-center gap-1.5">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            ROM thật · {emuModels[secondaryModel]}
                          </span>
                          <button
                            type="button"
                            onClick={toggleSound}
                            title={soundEnabled ? "Tắt tiếng phím" : "Bật tiếng phím"}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-azota-card border border-azota-border text-[10px] font-semibold text-azota-muted hover:text-azota-text transition"
                          >
                            {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSecondaryResetNonce((n) => n + 1)}
                            title="Khởi động lại máy tính"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-azota-card border border-azota-border text-[10px] font-semibold text-azota-muted hover:text-azota-text transition"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        </div>
                        <CasioFrame
                          emuModelId={emuModels[secondaryModel]!}
                          modelLabel={`Casio ${secondaryModel}`}
                          themeColor={
                            themeId === "original"
                              ? "original"
                              : CALC_SKIN_THEMES.find((t) => t.id === themeId)?.swatch || "original"
                          }
                          customImage={skinImage || null}
                          soundEnabled={soundEnabled}
                          resetNonce={secondaryResetNonce}
                          width={350}
                          height={678}
                        />
                      </div>
                    ) : (
                      <CasioCalculator
                        model={secondaryModel}
                        themeId={themeId}
                        skinImage={skinImage}
                        soundEnabled={soundEnabled}
                        onToggleSound={toggleSound}
                        onClose={() => setShowSecond(false)}
                        onHistoryChange={setHistory}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Right panel: Skin theme swatch pill */}
              <div className="space-y-3">
                <section className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card space-y-3">
                  <div className="text-xs font-bold text-azota-text">Màu vỏ máy</div>
                  <div className="flex flex-wrap gap-2">
                    {CALC_SKIN_THEMES.map((t) => {
                      const active = themeId === t.id && !skinImage;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          title={t.label}
                          aria-label={t.label}
                          onClick={() => changeTheme(t.id)}
                          className={`w-8 h-8 rounded-full border-2 transition ${
                            active
                              ? "border-azota-purple scale-110 ring-2 ring-azota-purple/30"
                              : "border-azota-border hover:scale-105"
                          }`}
                          style={{ background: t.swatch }}
                        />
                      );
                    })}
                  </div>
                  <div className="pt-2 border-t border-azota-borderSubtle flex items-center justify-between gap-2 text-[11px]">
                    <label className="inline-flex items-center gap-1 text-azota-muted hover:text-azota-text cursor-pointer font-semibold">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Tải ảnh vỏ máy</span>
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => handleUploadImage(e.target.files?.[0])}
                      />
                    </label>
                    {skinImage && (
                      <button
                        type="button"
                        onClick={() => changeTheme("original")}
                        className="text-azota-muted hover:text-azota-text"
                        title="Đặt lại vỏ máy"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {skinNote && <p className="text-[11px] text-rose-500">{skinNote}</p>}
                </section>

                <section className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card space-y-2.5">
                  <div className="text-xs font-bold text-azota-text">Tham khảo bản web</div>
                  <div className="flex flex-col gap-1.5">
                    {[
                      ["Casio fx-580VN X", "https://maytinhcasiocu.com/may-tinh-casio-online"],
                      ["Casio fx-570VN PLUS", "https://maytinhcasiocu.com/may-tinh-casio-online/570vn-plus"],
                    ].map(([label, href]) => (
                      <a
                        key={href}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 rounded-lg bg-azota-canvas hover:bg-azota-pill border border-azota-borderSubtle text-[11px] font-semibold text-azota-text inline-flex items-center justify-between transition"
                      >
                        <span>{label}</span>
                        <ExternalLink className="w-3 h-3 text-azota-muted" />
                      </a>
                    ))}
                  </div>
                </section>
              </div>
            </div>

            {/* Formulas below */}
            <section className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card space-y-4">
              {current.groups.map(([groupTitle, items]) => (
                <div key={groupTitle} className="space-y-1.5">
                  <h2 className="text-sm font-bold text-azota-text">{groupTitle}</h2>
                  {items.map((formula) => (
                    <div
                      key={formula}
                      className="py-2 border-b last:border-b-0 border-azota-borderSubtle text-sm text-azota-text overflow-x-auto"
                    >
                      <span dangerouslySetInnerHTML={{ __html: renderMathText(formula) }} />
                    </div>
                  ))}
                </div>
              ))}
            </section>
          </div>
        )}

        {/* Chemistry tab */}
        {subjectId === "hoa" && (
          <div className="space-y-5">
            <ChemBalancerPanel />
            <PeriodicTablePanel />
          </div>
        )}

        {/* Other subjects */}
        {subjectId !== "toan" && (
          <section className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card space-y-5">
            {current.groups.map(([groupTitle, items]) => (
              <div key={groupTitle} className="space-y-1.5">
                <h2 className="text-sm font-bold text-azota-text">{groupTitle}</h2>
                {items.map((formula) => (
                  <div
                    key={formula}
                    className="py-2 border-b last:border-b-0 border-azota-borderSubtle text-sm text-azota-text overflow-x-auto"
                  >
                    <span dangerouslySetInnerHTML={{ __html: renderMathText(formula) }} />
                  </div>
                ))}
              </div>
            ))}
          </section>
        )}
      </div>
    </AppShell>
  );
}
