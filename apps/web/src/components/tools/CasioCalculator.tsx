"use client";

import katex from "katex";
import {
  BarChart3,
  Binary,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
  Copy,
  Delete,
  History,
  Home,
  Menu,
  Minus,
  MoreHorizontal,
  Power,
  Sigma,
  SlidersHorizontal,
  Table2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  computeStats,
  convertBaseN,
  evaluateCasio,
  exprToLatex,
  formatEngineering,
  generateFunctionTable,
  type BaseNResult,
  type StatsResult,
  type TableRow,
} from "@/lib/tools/casioCalc";
import { solveLinearSystem, solvePolynomial } from "@/lib/tools/equationSolver";
import "./casio.css";
import {
  CALC_MODELS,
  resolveSkinTheme,
  type CalcModelId,
} from "./casioThemes";

type CalcMode = "COMP" | "EQN" | "TABLE" | "STAT" | "BASE" | "HIST";
type EqnType = "deg2" | "deg3" | "sys2" | "sys3";

export interface CalcHistoryEntry {
  expr: string;
  result: string;
  value: number;
}

const HIST_STORAGE_KEY = "epiozota-calc-history";

const EQN_CONFIG: Record<EqnType, { label: string; rows: number; cols: string[] }> = {
  deg2: { label: "Bậc 2 (ax²+bx+c=0)", rows: 1, cols: ["a", "b", "c"] },
  deg3: { label: "Bậc 3 (ax³+bx²+cx+d=0)", rows: 1, cols: ["a", "b", "c", "d"] },
  sys2: { label: "Hệ 2 ẩn (x, y)", rows: 2, cols: ["x", "y", "="] },
  sys3: { label: "Hệ 3 ẩn (x, y, z)", rows: 3, cols: ["x", "y", "z", "="] },
};

let sharedAudioCtx: AudioContext | null = null;
function playKeyClick() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    const ctx = sharedAudioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.025);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.032);
  } catch {}
}

export interface CasioCalculatorProps {
  model?: CalcModelId;
  themeId?: string;
  skinImage?: string;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  compact?: boolean;
  scale?: number;
  onMinimize?: () => void;
  onClose?: () => void;
  onResultChange?: (result: string) => void;
  onHistoryChange?: (entries: CalcHistoryEntry[]) => void;
  externalExpr?: { expr: string; nonce: number } | null;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
}

export function CasioCalculator({
  model = "580vnx",
  themeId = "original",
  skinImage = "",
  soundEnabled = true,
  onToggleSound,
  compact = false,
  scale = 1,
  onMinimize,
  onClose,
  onResultChange,
  onHistoryChange,
  externalExpr,
  dragHandleProps,
}: CasioCalculatorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const theme = resolveSkinTheme(model, themeId);
  const modelInfo = CALC_MODELS.find((m) => m.id === model) || CALC_MODELS[0];
  const is880Family = model === "880" || model === "880plus";

  const [mode, setMode] = useState<CalcMode>("COMP");
  const [expr, setExpr] = useState("");
  const [display, setDisplay] = useState("0");
  const [lastValue, setLastValue] = useState(0);
  const [lastFraction, setLastFraction] = useState<string | null>(null);
  const [showFraction, setShowFraction] = useState(false);
  const [showEng, setShowEng] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [deg, setDeg] = useState(true);
  const [shift, setShift] = useState(false);
  const [alpha, setAlpha] = useState(false);
  const [memory, setMemory] = useState(0);
  const [ans, setAns] = useState(0);
  const [copied, setCopied] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [history, setHistory] = useState<CalcHistoryEntry[]>([]);
  const [histCursor, setHistCursor] = useState(-1);

  // EQN state
  const [eqnType, setEqnType] = useState<EqnType>("deg2");
  const [eqnVals, setEqnVals] = useState<Record<string, string>>({});
  const [eqnResult, setEqnResult] = useState<string[]>([]);

  // TABLE state
  const [tblExpr, setTblExpr] = useState("x^2-2x");
  const [tblStart, setTblStart] = useState("-2");
  const [tblEnd, setTblEnd] = useState("4");
  const [tblStep, setTblStep] = useState("1");
  const [tblRows, setTblRows] = useState<TableRow[]>([]);

  // STAT state
  const [statInput, setStatInput] = useState("4, 5, 6, 7, 8");
  const [statRes, setStatRes] = useState<StatsResult | null>(null);
  const [statErr, setStatErr] = useState("");

  // BASE-N state
  const [baseFrom, setBaseFrom] = useState<10 | 16 | 2 | 8>(10);
  const [baseInput, setBaseInput] = useState("255");
  const [baseRes, setBaseRes] = useState<BaseNResult>({ dec: "255", hex: "FF", bin: "11111111", oct: "377" });
  const [baseErr, setBaseErr] = useState("");

  const click = () => {
    if (soundEnabled) playKeyClick();
  };

  useEffect(() => {
    try {
      const savedHist = localStorage.getItem(HIST_STORAGE_KEY);
      if (savedHist) {
        const parsed = JSON.parse(savedHist) as CalcHistoryEntry[];
        setHistory(parsed);
        onHistoryChange?.(parsed);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (externalExpr && externalExpr.expr) {
      setExpr(externalExpr.expr);
      setMode("COMP");
      setShowMenu(false);
      setErrorText("");
      inputRef.current?.focus();
    }
  }, [externalExpr]);

  const latexPreview = useMemo(() => {
    if (!expr.trim()) return "";
    try {
      return katex.renderToString(exprToLatex(expr), {
        throwOnError: false,
        strict: false,
        displayMode: false,
      });
    } catch {
      return "";
    }
  }, [expr]);

  const pushHistory = (entry: CalcHistoryEntry) => {
    setHistory((prev) => {
      const next = [entry, ...prev.filter((x) => x.expr !== entry.expr)].slice(0, 25);
      try {
        localStorage.setItem(HIST_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      onHistoryChange?.(next);
      return next;
    });
    setHistCursor(-1);
  };

  const clearMod = () => {
    setShift(false);
    setAlpha(false);
  };

  const insertToken = (primary: string, shifted?: string, alphaTok?: string) => {
    click();
    let tok = primary;
    if (shift && shifted !== undefined) tok = shifted;
    else if (alpha && alphaTok !== undefined) tok = alphaTok;
    setErrorText("");
    setMode("COMP");
    setShowMenu(false);
    setExpr((prev) => prev + tok);
    clearMod();
    inputRef.current?.focus();
  };

  const handleEvaluate = () => {
    click();
    const src = expr.trim();
    if (!src) return;
    try {
      const res = evaluateCasio(src, deg, ans);
      setAns(res.value);
      setLastValue(res.value);
      setLastFraction(res.fraction);
      setShowFraction(false);
      setShowEng(false);
      setDisplay(res.display);
      setErrorText("");
      pushHistory({ expr: src, result: res.display, value: res.value });
      onResultChange?.(res.display);
    } catch (e) {
      setErrorText((e as Error).message || "Syntax ERROR");
      setDisplay("ERROR");
    }
    clearMod();
  };

  const handleDelete = () => {
    click();
    setErrorText("");
    setExpr((prev) => {
      for (const multi of [
        "asin(", "acos(", "atan(", "sin(", "cos(", "tan(",
        "log(", "ln(", "abs(", "Ans", "×10^(", "10^(", "e^(",
      ]) {
        if (prev.endsWith(multi)) return prev.slice(0, -multi.length);
      }
      return prev.slice(0, -1);
    });
  };

  const handleAllClear = () => {
    click();
    setExpr("");
    setDisplay("0");
    setErrorText("");
    setLastFraction(null);
    setShowFraction(false);
    setShowEng(false);
    setShowMenu(false);
    setMode("COMP");
    clearMod();
    onResultChange?.("0");
  };

  const handleToggleSD = () => {
    click();
    if (errorText) return;
    setShowEng(false);
    if (lastFraction) {
      setShowFraction((v) => {
        const next = !v;
        onResultChange?.(next ? lastFraction : display);
        return next;
      });
    }
  };

  const handleToggleEng = () => {
    click();
    if (errorText) return;
    setShowFraction(false);
    setShowEng((v) => !v);
  };

  const handleMemoryAdd = () => {
    click();
    setMemory((m) => m + (shift ? -lastValue : lastValue));
    clearMod();
  };

  const handleRecallMemory = () => {
    click();
    setExpr((prev) => prev + String(Number(memory.toPrecision(10))));
    clearMod();
  };

  const handleCursor = (dir: "up" | "down" | "left" | "right") => {
    click();
    if (dir === "up" && history.length > 0) {
      const next = Math.min(history.length - 1, histCursor + 1);
      setHistCursor(next);
      setExpr(history[next].expr);
      setDisplay(history[next].result);
      setLastValue(history[next].value);
      setMode("COMP");
    } else if (dir === "down") {
      if (histCursor <= 0) {
        setHistCursor(-1);
        setExpr("");
      } else {
        const next = histCursor - 1;
        setHistCursor(next);
        setExpr(history[next].expr);
        setDisplay(history[next].result);
        setLastValue(history[next].value);
      }
    } else if (inputRef.current) {
      const el = inputRef.current;
      const pos = el.selectionStart ?? el.value.length;
      const nextPos = dir === "left" ? Math.max(0, pos - 1) : Math.min(el.value.length, pos + 1);
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    }
  };

  const getShownResult = (): string => {
    if (errorText) return errorText;
    if (showFraction && lastFraction) return lastFraction;
    if (showEng) return formatEngineering(lastValue);
    return display;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getShownResult());
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };

  const handleSolveEqn = () => {
    click();
    const cfg = EQN_CONFIG[eqnType];
    const matrix = Array.from({ length: cfg.rows }, (_, r) =>
      cfg.cols.map((_, c) => {
        const s = (eqnVals[`${r}-${c}`] ?? "").trim().replace(",", ".");
        return s === "" ? NaN : Number(s);
      })
    );
    const out = cfg.rows === 1 ? solvePolynomial(matrix[0]) : solveLinearSystem(matrix);
    setEqnResult(out);
    if (out[0]) onResultChange?.(out[0]);
  };

  const handleBuildTable = () => {
    click();
    const rows = generateFunctionTable(
      tblExpr,
      Number(tblStart.replace(",", ".")),
      Number(tblEnd.replace(",", ".")),
      Number(tblStep.replace(",", ".")),
      deg
    );
    setTblRows(rows);
  };

  const handleCalcStats = () => {
    click();
    try {
      const vals = statInput
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map((x) => Number(x));
      setStatRes(computeStats(vals));
      setStatErr("");
    } catch (e) {
      setStatErr((e as Error).message);
      setStatRes(null);
    }
  };

  const handleConvertBase = (raw: string, from: 10 | 16 | 2 | 8) => {
    setBaseInput(raw);
    setBaseFrom(from);
    try {
      setBaseRes(convertBaseN(raw, from));
      setBaseErr("");
    } catch (e) {
      setBaseErr((e as Error).message);
    }
  };

  const SubLabels = ({ s, a, b }: { s?: string; a?: string; b?: string }) => (
    <div className="casio-sub-label">
      <span style={{ color: theme.shiftLabel }}>{s || ""}</span>
      <span style={{ color: b ? theme.baseLabel : theme.alphaLabel }}>{b || a || ""}</span>
    </div>
  );

  const FracIcon = () => (
    <span className="inline-flex flex-col items-center leading-none" aria-hidden="true">
      <span className="w-2.5 h-[5px] border border-current rounded-[1px]" />
      <span className="w-3.5 h-[1.5px] bg-current my-[1.5px]" />
      <span className="w-2.5 h-[5px] border border-current rounded-[1px]" />
    </span>
  );

  const sciStyle: React.CSSProperties = {
    background: theme.sciKeyBg,
    color: theme.sciKeyText,
    borderColor: theme.sciKeyBorder,
  };
  const numStyle: React.CSSProperties = {
    background: theme.numKeyBg,
    color: theme.numKeyText,
    borderColor: theme.numKeyBorder,
  };

  const sciBtnCls = "casio-sci-key w-full h-[34px] text-[12.5px] font-bold flex items-center justify-center";
  const numBtnCls = "casio-num-key w-full h-[44px] text-[19px] font-extrabold flex items-center justify-center";
  const roundBtnCls = "casio-round-key w-full h-[38px] text-[17px] font-extrabold flex items-center justify-center";

  const shellContent = (
    <div
      className="casio-shell casio-carbon-grain w-[368px] select-none bg-cover bg-center"
      style={{
        backgroundColor: theme.bodyBorder,
        backgroundImage: skinImage
          ? `linear-gradient(rgba(15,23,42,0.3), rgba(15,23,42,0.44)), url(${skinImage})`
          : theme.bodyBg,
        borderColor: theme.bodyBorder,
        color: theme.textColor,
      }}
    >
      {/* Authentic Brand Header (also drag handle) */}
      <div
        {...dragHandleProps}
        className={`flex items-center justify-between px-1 mb-1.5 ${
          dragHandleProps ? "cursor-grab active:cursor-grabbing" : ""
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {model === "799vn" ? (
            <div className="flex items-baseline gap-1.5">
              <span
                className="text-[15px] font-black italic tracking-tight"
                style={{ color: theme.textColor }}
              >
                FLEXIO
              </span>
              <span
                className="text-[9.5px] font-bold"
                style={{ color: theme.subTextColor }}
              >
                Fx799VN
              </span>
            </div>
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span
                className="text-[13.5px] font-black tracking-wider"
                style={{ color: theme.textColor }}
              >
                {modelInfo.brandName}
              </span>
              <span
                className="text-[9px] font-semibold opacity-80"
                style={{ color: theme.subTextColor }}
              >
                {modelInfo.fullName}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              className="w-6 h-6 rounded-full border flex items-center justify-center transition"
              style={{
                borderColor: "rgba(255,255,255,0.22)",
                backgroundColor: "rgba(0,0,0,0.2)",
                color: theme.textColor,
              }}
              title={soundEnabled ? "Tắt tiếng bấm phím" : "Bật tiếng bấm phím"}
              aria-label="Âm thanh phím"
            >
              {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              click();
              setShowMenu((v) => !v);
            }}
            className="h-6 px-2 rounded-full border text-[9.5px] font-bold inline-flex items-center gap-1 transition"
            style={{
              borderColor: "rgba(255,255,255,0.22)",
              backgroundColor: "rgba(0,0,0,0.22)",
              color: theme.textColor,
            }}
          >
            <Menu className="w-2.5 h-2.5" />
            <span>Menu</span>
          </button>
          {onMinimize && (
            <button
              type="button"
              onClick={onMinimize}
              className="w-6 h-6 rounded-full border flex items-center justify-center transition"
              style={{
                borderColor: "rgba(255,255,255,0.22)",
                backgroundColor: "rgba(0,0,0,0.22)",
                color: theme.textColor,
              }}
              title="Thu nhỏ xuống góc"
              aria-label="Thu nhỏ máy tính"
            >
              <Minus className="w-3 h-3" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 rounded-full border flex items-center justify-center hover:bg-rose-500/80 transition"
              style={{
                borderColor: "rgba(255,255,255,0.22)",
                backgroundColor: "rgba(0,0,0,0.22)",
                color: theme.textColor,
              }}
              title="Đóng máy tính"
              aria-label="Đóng máy tính"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Top model stamp */}
      {modelInfo.stampPlacement === "top" && (
        <div
          className="casio-stamp text-center mb-1"
          style={{ color: themeId === "original" ? modelInfo.stampColor : theme.subTextColor }}
        >
          {modelInfo.stamp}
        </div>
      )}

      {/* Recessed Dot-Matrix LCD Display */}
      <div
        className="casio-lcd-bezel mb-1.5"
        style={{ backgroundColor: theme.bezelBg }}
      >
        <div
          className="casio-lcd-screen px-3 py-2 min-h-[124px] flex flex-col justify-between"
          style={{
            backgroundColor: theme.lcdBg,
            borderColor: theme.lcdBorder,
            color: theme.lcdText,
          }}
        >
          {/* LCD status bar */}
          <div className="flex items-center justify-between text-[8px] font-bold font-mono border-b border-slate-900/15 pb-0.5 mb-1">
            <div className="flex items-center gap-1">
              <span className={`px-1 rounded ${shift ? "bg-slate-900 text-[#dce5d5]" : "opacity-25"}`}>S</span>
              <span className={`px-1 rounded ${alpha ? "bg-slate-900 text-[#dce5d5]" : "opacity-25"}`}>A</span>
              <span className="px-1 rounded bg-slate-900/10">√□</span>
              <button
                type="button"
                onClick={() => {
                  click();
                  setDeg((d) => !d);
                }}
                className="px-1 rounded bg-slate-900 text-[#dce5d5]"
                title="Đổi DEG / RAD"
              >
                {deg ? "D" : "R"}
              </button>
              <span className="px-1 rounded bg-slate-900/10">{mode}</span>
              {memory !== 0 && <span className="px-1 rounded bg-slate-900/20">M</span>}
              {showFraction && lastFraction && <span className="px-1 rounded bg-slate-900/20">a/b</span>}
              {showEng && <span className="px-1 rounded bg-slate-900/20">ENG</span>}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-0.5 px-1 rounded hover:bg-slate-900/10"
              style={{ color: "#0f172a" }}
            >
              {copied ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
              <span>{copied ? "OK" : "Copy"}</span>
            </button>
          </div>

          {showMenu ? (
            /* ClassWiz 6-Icon Graphic Menu matching real 880BTG PLUS photo */
            <div className="grid grid-cols-3 gap-1 py-0.5">
              {(
                [
                  { id: "COMP", label: "1 Calculate", icon: Calculator },
                  { id: "EQN", label: "2 Equation", icon: Sigma },
                  { id: "TABLE", label: "3 Table", icon: Table2 },
                  { id: "STAT", label: "4 Statistics", icon: BarChart3 },
                  { id: "BASE", label: "5 Base-N", icon: Binary },
                  { id: "HIST", label: "6 History", icon: History },
                ] as const
              ).map((app) => {
                const Icon = app.icon;
                const active = mode === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      click();
                      setMode(app.id);
                      setShowMenu(false);
                    }}
                    className={`rounded-md py-1 px-0.5 flex flex-col items-center justify-center gap-0.5 border text-[8.5px] font-bold transition ${
                      active
                        ? "bg-slate-900 border-slate-900"
                        : "bg-slate-900/5 border-slate-900/20 hover:bg-slate-900/15"
                    }`}
                    style={{ color: active ? "#dce5d5" : "#0f172a" }}
                  >
                    <Icon className="w-3.5 h-3.5" strokeWidth={2.2} />
                    <span className="leading-none">{app.label}</span>
                  </button>
                );
              })}
            </div>
          ) : mode === "COMP" ? (
            <div className="flex flex-col justify-between flex-1">
              <div className="space-y-0.5">
                {latexPreview && (
                  <div
                    className="casio-lcd-katex overflow-x-auto whitespace-nowrap leading-none py-0.5"
                    dangerouslySetInnerHTML={{ __html: latexPreview }}
                  />
                )}
                <div className="flex items-center">
                  <input
                    ref={inputRef}
                    aria-label="Biểu thức máy tính"
                    value={expr}
                    onChange={(e) => {
                      setExpr(e.target.value);
                      setErrorText("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleEvaluate();
                      } else if (e.key === "Escape") {
                        handleAllClear();
                      }
                    }}
                    placeholder=""
                    className="w-full bg-transparent outline-none font-mono text-[13px] font-semibold text-slate-900/80"
                  />
                  {!expr && <span className="casio-lcd-cursor shrink-0" />}
                </div>
              </div>
              <div
                aria-live="polite"
                className={`text-right font-mono font-extrabold break-all pt-1 ${
                  errorText ? "text-[12px] text-rose-800" : "text-[28px] leading-none tracking-tight"
                }`}
                style={{ color: errorText ? "#9f1239" : "#0f172a" }}
              >
                {getShownResult()}
              </div>
            </div>
          ) : mode === "EQN" ? (
            <div className="space-y-1 text-[9.5px] font-mono">
              <select
                value={eqnType}
                onChange={(e) => {
                  setEqnType(e.target.value as EqnType);
                  setEqnVals({});
                  setEqnResult([]);
                }}
                className="w-full h-5 rounded bg-white/70 border border-slate-900/25 px-1 text-[9px] font-bold outline-none"
                style={{ color: "#0f172a" }}
              >
                {(Object.keys(EQN_CONFIG) as EqnType[]).map((k) => (
                  <option key={k} value={k}>{EQN_CONFIG[k].label}</option>
                ))}
              </select>
              {Array.from({ length: EQN_CONFIG[eqnType].rows }, (_, r) => (
                <div key={r} className="flex gap-1">
                  {EQN_CONFIG[eqnType].cols.map((col, c) => (
                    <input
                      key={col}
                      placeholder={col}
                      value={eqnVals[`${r}-${c}`] ?? ""}
                      onChange={(e) => setEqnVals({ ...eqnVals, [`${r}-${c}`]: e.target.value })}
                      className="flex-1 min-w-0 h-5 rounded bg-white/75 border border-slate-900/25 px-0.5 text-[9.5px] text-center outline-none"
                      style={{ color: "#0f172a" }}
                    />
                  ))}
                </div>
              ))}
              <div className="flex items-center justify-between gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={handleSolveEqn}
                  className="px-2 py-0.5 rounded bg-slate-900 text-[9px] font-bold"
                  style={{ color: "#dce5d5" }}
                >
                  Giải
                </button>
                <div className="text-right text-[9.5px] font-bold leading-tight">
                  {eqnResult.map((l) => <div key={l}>{l}</div>)}
                </div>
              </div>
            </div>
          ) : mode === "TABLE" ? (
            <div className="space-y-1 text-[9px] font-mono">
              <div className="flex gap-1">
                <input
                  value={tblExpr}
                  onChange={(e) => setTblExpr(e.target.value)}
                  placeholder="f(x)"
                  className="flex-1 h-5 rounded bg-white/75 border border-slate-900/25 px-1 outline-none"
                  style={{ color: "#0f172a" }}
                />
                <button
                  type="button"
                  onClick={handleBuildTable}
                  className="px-2 rounded bg-slate-900 font-bold"
                  style={{ color: "#dce5d5" }}
                >
                  Lập
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                <input value={tblStart} onChange={(e) => setTblStart(e.target.value)} placeholder="Start" className="h-4 rounded bg-white/70 border border-slate-900/20 px-1 text-center outline-none" style={{ color: "#0f172a" }} />
                <input value={tblEnd} onChange={(e) => setTblEnd(e.target.value)} placeholder="End" className="h-4 rounded bg-white/70 border border-slate-900/20 px-1 text-center outline-none" style={{ color: "#0f172a" }} />
                <input value={tblStep} onChange={(e) => setTblStep(e.target.value)} placeholder="Step" className="h-4 rounded bg-white/70 border border-slate-900/20 px-1 text-center outline-none" style={{ color: "#0f172a" }} />
              </div>
              <div className="max-h-12 overflow-y-auto border-t border-slate-900/15 pt-0.5">
                {tblRows.length === 0 ? (
                  <div className="text-center opacity-60 py-1">Bấm &quot;Lập&quot; để xem bảng</div>
                ) : (
                  tblRows.map((row) => (
                    <div key={row.x} className="flex justify-between px-1 border-b border-slate-900/10">
                      <span>x = {row.x}</span>
                      <span className="font-bold">f(x) = {row.fx}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : mode === "STAT" ? (
            <div className="space-y-1 text-[9px] font-mono">
              <div className="flex gap-1">
                <input
                  value={statInput}
                  onChange={(e) => setStatInput(e.target.value)}
                  placeholder="1, 2, 3..."
                  className="flex-1 h-5 rounded bg-white/75 border border-slate-900/25 px-1 outline-none"
                  style={{ color: "#0f172a" }}
                />
                <button
                  type="button"
                  onClick={handleCalcStats}
                  className="px-2 rounded bg-slate-900 font-bold"
                  style={{ color: "#dce5d5" }}
                >
                  Tính
                </button>
              </div>
              {statErr ? (
                <div className="text-rose-800">{statErr}</div>
              ) : statRes ? (
                <div className="grid grid-cols-2 gap-x-2 text-[9px] leading-snug pt-0.5">
                  <div>n = <b>{statRes.n}</b></div>
                  <div>Σx = <b>{statRes.sum}</b></div>
                  <div>x̄ = <b>{statRes.mean}</b></div>
                  <div>σx = <b>{statRes.popStd}</b></div>
                  <div>sx = <b>{statRes.sampleStd}</b></div>
                  <div>[{statRes.min}, {statRes.max}]</div>
                </div>
              ) : (
                <div className="opacity-60 text-center py-2">Nhập dãy số rồi bấm Tính</div>
              )}
            </div>
          ) : mode === "BASE" ? (
            <div className="space-y-1 text-[9px] font-mono">
              <div className="flex gap-1">
                <select
                  value={baseFrom}
                  onChange={(e) => handleConvertBase(baseInput, Number(e.target.value) as 10 | 16 | 2 | 8)}
                  className="h-5 rounded bg-white/75 border border-slate-900/25 px-1 font-bold outline-none"
                  style={{ color: "#0f172a" }}
                >
                  <option value={10}>DEC</option>
                  <option value={16}>HEX</option>
                  <option value={2}>BIN</option>
                  <option value={8}>OCT</option>
                </select>
                <input
                  value={baseInput}
                  onChange={(e) => handleConvertBase(e.target.value, baseFrom)}
                  className="flex-1 h-5 rounded bg-white/75 border border-slate-900/25 px-1 outline-none"
                  style={{ color: "#0f172a" }}
                />
              </div>
              {baseErr ? (
                <div className="text-rose-800">{baseErr}</div>
              ) : (
                <div className="grid grid-cols-2 gap-x-2 text-[8.5px] leading-snug pt-0.5">
                  <div className="truncate">DEC: <b>{baseRes.dec}</b></div>
                  <div className="truncate">HEX: <b>{baseRes.hex}</b></div>
                  <div className="truncate">OCT: <b>{baseRes.oct}</b></div>
                  <div className="truncate">BIN: <b>{baseRes.bin}</b></div>
                </div>
              )}
            </div>
          ) : (
            <div className="max-h-20 overflow-y-auto space-y-0.5 font-mono text-[9.5px]">
              {history.length === 0 ? (
                <div className="text-center opacity-60 py-4">Chưa có phép tính nào</div>
              ) : (
                history.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setExpr(item.expr);
                      setDisplay(item.result);
                      setLastValue(item.value);
                      setMode("COMP");
                    }}
                    className="w-full text-left px-1 py-0.5 rounded hover:bg-slate-900/10 flex items-center justify-between gap-2"
                    style={{ color: "#0f172a" }}
                  >
                    <span className="truncate opacity-80">{item.expr}</span>
                    <span className="font-bold shrink-0">= {item.result}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom model stamp (ClassWiz under LCD right on 880 / 880plus) */}
      {modelInfo.stampPlacement === "bottom" && (
        <div
          className="casio-stamp text-right pr-2 mb-1.5"
          style={{ color: themeId === "original" ? modelInfo.stampColor : theme.subTextColor }}
        >
          {modelInfo.stamp}
        </div>
      )}

      {/* === 880 / 880 PLUS FAMILY LAYOUT === */}
      {is880Family ? (
        <div className="space-y-2 pt-0.5">
          {/* Top utility cluster + cross OK + scroll pill */}
          <div className="grid grid-cols-[68px_1fr_34px] items-center gap-2">
            <div className="grid grid-cols-2 gap-1.5">
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[6px] font-bold" style={{ color: theme.subTextColor }}>ON</span>
                <button type="button" onClick={handleAllClear} className="casio-round-key w-7 h-7 flex items-center justify-center" style={numStyle} aria-label="ON">
                  <Power className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[6px] font-bold" style={{ color: theme.subTextColor }}>HOME</span>
                <button type="button" onClick={() => { click(); setShowMenu(true); }} className="casio-round-key w-7 h-7 flex items-center justify-center" style={numStyle} aria-label="HOME">
                  <Home className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[5.5px] font-bold" style={{ color: theme.subTextColor }}>SETTINGS</span>
                <button type="button" onClick={() => { click(); setShowMenu((v) => !v); }} className="casio-round-key w-7 h-7 flex items-center justify-center" style={numStyle} aria-label="SETTINGS">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[6px] font-bold" style={{ color: theme.subTextColor }}>BACK</span>
                <button type="button" onClick={handleDelete} className="casio-round-key w-7 h-7 flex items-center justify-center" style={numStyle} aria-label="BACK">
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-0.5 w-[94px] mx-auto items-center justify-items-center">
              <div />
              <button type="button" onClick={() => handleCursor("up")} className="casio-round-key w-7 h-6 flex items-center justify-center" style={numStyle} aria-label="Lên"><ChevronUp className="w-3.5 h-3.5" /></button>
              <div />
              <button type="button" onClick={() => handleCursor("left")} className="casio-round-key w-7 h-7 flex items-center justify-center" style={numStyle} aria-label="Trái"><ChevronLeft className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={handleEvaluate} className="casio-round-key w-8 h-8 text-[10px] font-extrabold flex items-center justify-center" style={numStyle}>OK</button>
              <button type="button" onClick={() => handleCursor("right")} className="casio-round-key w-7 h-7 flex items-center justify-center" style={numStyle} aria-label="Phải"><ChevronRight className="w-3.5 h-3.5" /></button>
              <div />
              <button type="button" onClick={() => handleCursor("down")} className="casio-round-key w-7 h-6 flex items-center justify-center" style={numStyle} aria-label="Xuống"><ChevronDown className="w-3.5 h-3.5" /></button>
              <div />
            </div>

            <div className="casio-round-key w-7 h-[64px] flex flex-col items-center justify-between py-1.5 mx-auto" style={numStyle}>
              <button type="button" onClick={() => handleCursor("up")} aria-label="Cuộn lên"><ChevronsUp className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => handleCursor("down")} aria-label="Cuộn xuống"><ChevronsDown className="w-3.5 h-3.5" /></button>
            </div>
          </div>

          {/* 5-key bar with signature champagne-gold (880plus) or lavender (880) SHIFT */}
          <div className="grid grid-cols-5 gap-1.5">
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-[6.5px] font-bold" style={{ color: theme.shiftLabel }}>SHIFT</span>
              <button
                type="button"
                onClick={() => { click(); setShift((s) => !s); setAlpha(false); }}
                className={`casio-round-key w-full h-7 text-[11px] font-extrabold flex items-center justify-center ${shift ? "ring-2 ring-amber-300" : ""}`}
                style={{ background: theme.shiftBtnBg, color: theme.shiftBtnText }}
              >
                ↑
              </button>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-[6px] font-bold" style={{ color: theme.subTextColor }}>VARIABLE</span>
              <button type="button" onClick={() => insertToken("x")} className="casio-round-key w-full h-7 text-[10px] font-bold flex items-center justify-center" style={numStyle}>x</button>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-[6px] font-bold" style={{ color: theme.subTextColor }}>FUNCTION</span>
              <button type="button" onClick={() => { click(); setMode("TABLE"); setShowMenu(false); }} className="casio-round-key w-full h-7 text-[10px] font-bold flex items-center justify-center" style={numStyle}>f(x)</button>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-[6px] font-bold" style={{ color: theme.subTextColor }}>CATALOG</span>
              <button type="button" onClick={() => { click(); setShowMenu(true); }} className="casio-round-key w-full h-7 flex items-center justify-center" style={numStyle}><BookOpen className="w-3.5 h-3.5" /></button>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-[6px] font-bold" style={{ color: theme.subTextColor }}>TOOLS</span>
              <button type="button" onClick={() => { click(); setMode("EQN"); setShowMenu(false); }} className="casio-round-key w-full h-7 flex items-center justify-center" style={numStyle}><MoreHorizontal className="w-3.5 h-3.5" /></button>
            </div>
          </div>

          {/* 2 rows x 6 round sci keys */}
          <div className="grid grid-cols-6 gap-x-1 gap-y-1">
            <div><SubLabels s="π" /><button type="button" className="casio-round-key w-full h-[32px] text-[12px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("π", "e")}>π</button></div>
            <div><SubLabels s="a/b" /><button type="button" className="casio-round-key w-full h-[32px] text-[12px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("/")}><FracIcon /></button></div>
            <div><SubLabels s="∛" /><button type="button" className="casio-round-key w-full h-[32px] text-[12px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("√(", "∛(")}>√□</button></div>
            <div><SubLabels s="x⁻¹" /><button type="button" className="casio-round-key w-full h-[32px] text-[12px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("^", "x⁻¹")}>xⁿ</button></div>
            <div><SubLabels s="x³" /><button type="button" className="casio-round-key w-full h-[32px] text-[12px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("²", "³")}>x²</button></div>
            <div><SubLabels s="ln" /><button type="button" className="casio-round-key w-full h-[32px] text-[11.5px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("log(", "ln(")}>log</button></div>

            <div><SubLabels s="nCr" /><button type="button" className="casio-round-key w-full h-[32px] text-[11.5px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("Ans", "C")}>Ans</button></div>
            <div><SubLabels s="sin⁻¹" /><button type="button" className="casio-round-key w-full h-[32px] text-[11.5px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("sin(", "asin(")}>sin</button></div>
            <div><SubLabels s="cos⁻¹" /><button type="button" className="casio-round-key w-full h-[32px] text-[11.5px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("cos(", "acos(")}>cos</button></div>
            <div><SubLabels s="tan⁻¹" /><button type="button" className="casio-round-key w-full h-[32px] text-[11.5px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("tan(", "atan(")}>tan</button></div>
            <div><SubLabels s="abs" /><button type="button" className="casio-round-key w-full h-[32px] text-[12px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken("(", "abs(")}>(</button></div>
            <div><SubLabels s="!" /><button type="button" className="casio-round-key w-full h-[32px] text-[12px] font-bold flex items-center justify-center" style={sciStyle} onClick={() => insertToken(")", "!")}>)</button></div>
          </div>

          {/* 880 circular numeric pad */}
          <div className="grid grid-cols-5 gap-1.5 pt-0.5">
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("7")}>7</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("8")}>8</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("9")}>9</button>
            <button type="button" className={roundBtnCls} style={{ background: theme.delBg, color: theme.delText }} onClick={handleDelete} aria-label="DEL"><Delete className="w-4 h-4" /></button>
            <button type="button" className={roundBtnCls} style={{ background: theme.acBg, color: theme.acText }} onClick={handleAllClear}>AC</button>

            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("4")}>4</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("5")}>5</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("6")}>6</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("×")}>×</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("÷")}>÷</button>

            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("1")}>1</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("2")}>2</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("3")}>3</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("+")}>+</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("-")}>-</button>

            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken("0")}>0</button>
            <button type="button" className={roundBtnCls} style={numStyle} onClick={() => insertToken(".")}>.</button>
            <button type="button" className={`${roundBtnCls} text-[10px]`} style={numStyle} onClick={() => insertToken("×10^(", "π", "e")}>×10ˣ</button>
            <button type="button" className={`${roundBtnCls} text-[8px]`} style={numStyle} onClick={handleToggleSD}>FORMAT</button>
            <button type="button" className={`${roundBtnCls} text-[10px] font-extrabold`} style={numStyle} onClick={handleEvaluate}>EXE</button>
          </div>
        </div>
      ) : (
        /* === 580VNX / 799VN / 570VN LAYOUTS === */
        <div className="space-y-1.5 pt-0.5">
          {/* Brushed metallic buttons + model-specific D-pad */}
          <div className="grid grid-cols-[1fr_90px_1fr] items-center gap-1 mb-0.5">
            <div className="grid grid-cols-2 gap-1.5">
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[6.5px] font-bold" style={{ color: theme.shiftLabel }}>SHIFT</span>
                <button
                  type="button"
                  onClick={() => { click(); setShift((s) => !s); setAlpha(false); }}
                  className={`casio-metal-btn w-[34px] h-[34px] ${shift ? "ring-2 ring-amber-300" : ""}`}
                  style={shift ? { background: "#facc15" } : undefined}
                  aria-label="SHIFT"
                />
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[6.5px] font-bold" style={{ color: theme.alphaLabel }}>ALPHA</span>
                <button
                  type="button"
                  onClick={() => { click(); setAlpha((a) => !a); setShift(false); }}
                  className={`casio-metal-btn w-[34px] h-[34px] ${alpha ? "ring-2 ring-rose-300" : ""}`}
                  style={alpha ? { background: "#fb7185" } : undefined}
                  aria-label="ALPHA"
                />
              </div>
            </div>

            {model === "799vn" ? (
              <div className="casio-dpad-799 mx-auto">
                <button type="button" onClick={() => handleCursor("up")} style={{ top: 0, left: "22%", width: "56%", height: "38%", clipPath: "polygon(0 0, 100% 0, 70% 100%, 30% 100%)" }} aria-label="Lên"><ChevronUp className="w-3.5 h-3.5 -mt-1" /></button>
                <button type="button" onClick={() => handleCursor("down")} style={{ bottom: 0, left: "22%", width: "56%", height: "38%", clipPath: "polygon(30% 0, 70% 0, 100% 100%, 0 100%)" }} aria-label="Xuống"><ChevronDown className="w-3.5 h-3.5 mt-1" /></button>
                <button type="button" onClick={() => handleCursor("left")} style={{ left: 0, top: "14%", width: "36%", height: "72%", clipPath: "polygon(0 0, 100% 30%, 100% 70%, 0 100%)" }} aria-label="Trái"><ChevronLeft className="w-3.5 h-3.5 -ml-1" /></button>
                <button type="button" onClick={() => handleCursor("right")} style={{ right: 0, top: "14%", width: "36%", height: "72%", clipPath: "polygon(0 30%, 100% 0, 100% 100%, 0 70%)" }} aria-label="Phải"><ChevronRight className="w-3.5 h-3.5 ml-1" /></button>
              </div>
            ) : model === "570vn" ? (
              <div className="casio-dpad-570 mx-auto">
                <div className="casio-dpad-570-center" />
                <button type="button" onClick={() => handleCursor("up")} className="w-7 h-5 rounded-full top-0" aria-label="Lên"><ChevronUp className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleCursor("down")} className="w-7 h-5 rounded-full bottom-0" aria-label="Xuống"><ChevronDown className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleCursor("left")} className="w-5 h-7 rounded-full left-1" aria-label="Trái"><ChevronLeft className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleCursor("right")} className="w-5 h-7 rounded-full right-1" aria-label="Phải"><ChevronRight className="w-3.5 h-3.5" /></button>
              </div>
            ) : (
              <div className="casio-dpad-580 mx-auto">
                <button type="button" onClick={() => handleCursor("up")} style={{ top: 2, left: "50%", transform: "translateX(-50%)", width: 32, height: 18, borderRadius: "10px 10px 4px 4px" }} aria-label="Lên"><ChevronUp className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleCursor("down")} style={{ bottom: 2, left: "50%", transform: "translateX(-50%)", width: 32, height: 18, borderRadius: "4px 4px 10px 10px" }} aria-label="Xuống"><ChevronDown className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleCursor("left")} style={{ left: 3, top: "50%", transform: "translateY(-50%)", width: 20, height: 28, borderRadius: "10px 4px 4px 10px" }} aria-label="Trái"><ChevronLeft className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleCursor("right")} style={{ right: 3, top: "50%", transform: "translateY(-50%)", width: 20, height: 28, borderRadius: "4px 10px 10px 4px" }} aria-label="Phải"><ChevronRight className="w-3.5 h-3.5" /></button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[6px] font-bold" style={{ color: theme.shiftLabel }}>
                  {model === "570vn" ? "MODE" : "SETUP"}
                </span>
                <button type="button" onClick={() => { click(); setShowMenu((v) => !v); }} className="casio-metal-btn w-[34px] h-[34px]" aria-label="MENU SETUP" />
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[6.5px] font-bold" style={{ color: theme.textColor }}>ON</span>
                <button type="button" onClick={handleAllClear} className="casio-metal-btn w-[34px] h-[34px]" aria-label="ON" />
              </div>
            </div>
          </div>

          {/* Scientific black keys 6 cols inside recessed key wells */}
          <div className="grid grid-cols-6 gap-x-1 gap-y-0.5">
            {model === "799vn" ? (
              <>
                <div><SubLabels s="EQN" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={() => { click(); setMode("EQN"); }}>CALC</button></div></div>
                <div><SubLabels s="d/dx" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("abs(")}>|x|</button></div></div>
                <div className="col-span-2" />
                <div><SubLabels s="TBL" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("x")}>x</button></div></div>
                <div><SubLabels s="MENU" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={() => { click(); setShowMenu(true); }}>OPTN</button></div></div>
              </>
            ) : model === "570vn" ? (
              <>
                <div><SubLabels s="EQN" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={() => { click(); setMode("EQN"); }}>CALC</button></div></div>
                <div><SubLabels s="d/dx" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("abs(")}>|x|</button></div></div>
                <div className="col-span-2" />
                <div><SubLabels s="x!" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("x⁻¹", "!")}>x⁻¹</button></div></div>
                <div><SubLabels s="10^" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9.5px]`} style={sciStyle} onClick={() => insertToken("log(", "10^(")}>log</button></div></div>
              </>
            ) : (
              <>
                <div><SubLabels s="MENU" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={() => { click(); setShowMenu(true); }}>OPTN</button></div></div>
                <div><SubLabels s="SOLVE" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={() => { click(); setMode("EQN"); }}>CALC</button></div></div>
                <div className="col-span-2" />
                <div><SubLabels s="TBL" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => { click(); setMode("TABLE"); }}>f(x)</button></div></div>
                <div><SubLabels s="%" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("x", "%")}>x</button></div></div>
              </>
            )}

            <div><SubLabels s="a b/c" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("/")}><FracIcon /></button></div></div>
            <div><SubLabels s="∛" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("√(", "∛(")}>√□</button></div></div>
            <div><SubLabels s="x³" b="DEC" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("²", "³")}>x²</button></div></div>
            <div><SubLabels s="x⁻¹" b="HEX" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("^", "x⁻¹")}>xⁿ</button></div></div>
            <div><SubLabels s="10^" b="BIN" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9.5px]`} style={sciStyle} onClick={() => insertToken("log(", "10^(")}>log</button></div></div>
            <div><SubLabels s="e^" b="OCT" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9.5px]`} style={sciStyle} onClick={() => insertToken("ln(", "e^(")}>ln</button></div></div>

            <div><SubLabels s="abs" a="A" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("-", "abs(", "π")}>(-)</button></div></div>
            <div><SubLabels s="nPr" a="nCr" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={() => insertToken("C", "P", "C")}>nCr</button></div></div>
            <div><SubLabels s={model === "570vn" ? "abs" : "x!"} /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken(model === "570vn" ? "abs(" : "x⁻¹", "!")}>{model === "570vn" ? "hyp" : "x⁻¹"}</button></div></div>
            <div><SubLabels s="sin⁻¹" a="D" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9.5px]`} style={sciStyle} onClick={() => insertToken("sin(", "asin(")}>sin</button></div></div>
            <div><SubLabels s="cos⁻¹" a="E" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9.5px]`} style={sciStyle} onClick={() => insertToken("cos(", "acos(")}>cos</button></div></div>
            <div><SubLabels s="tan⁻¹" a="F" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9.5px]`} style={sciStyle} onClick={() => insertToken("tan(", "atan(")}>tan</button></div></div>

            <div><SubLabels s="RCL" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={handleRecallMemory}>{model === "570vn" ? "RCL" : "STO"}</button></div></div>
            <div><SubLabels s="←" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={handleToggleEng}>ENG</button></div></div>
            <div><SubLabels s="%" a="e" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken("(", "%", "e")}>(</button></div></div>
            <div><SubLabels a="π" /><div className="casio-key-well"><button type="button" className={sciBtnCls} style={sciStyle} onClick={() => insertToken(")", undefined, "π")}>)</button></div></div>
            <div><SubLabels s="a/b" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={handleToggleSD}>S⇔D</button></div></div>
            <div><SubLabels s="M-" /><div className="casio-key-well"><button type="button" className={`${sciBtnCls} text-[9px]`} style={sciStyle} onClick={handleMemoryAdd}>M+</button></div></div>
          </div>

          {/* Numeric keypad 5 cols x 4 rows with authentic sub-labels */}
          <div className="grid grid-cols-5 gap-x-1.5 gap-y-0.5 pt-1.5">
            <div><SubLabels s="CONST" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("7")}>7</button></div></div>
            <div><SubLabels s="CONV" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("8")}>8</button></div></div>
            <div><SubLabels s="RESET" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("9")}>9</button></div></div>
            <div><SubLabels s="INS" a="UNDO" /><div className="casio-key-well"><button type="button" className={`${numBtnCls} text-[15px] font-black`} style={{ background: theme.delBg, color: theme.delText, borderColor: "rgba(255,255,255,0.42)" }} onClick={handleDelete}>DEL</button></div></div>
            <div><SubLabels s="OFF" /><div className="casio-key-well"><button type="button" className={`${numBtnCls} text-[15px] font-black`} style={{ background: theme.acBg, color: theme.acText, borderColor: "rgba(255,255,255,0.42)" }} onClick={handleAllClear}>AC</button></div></div>

            <div><SubLabels s="" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("4")}>4</button></div></div>
            <div><SubLabels s="" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("5")}>5</button></div></div>
            <div><SubLabels s="" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("6")}>6</button></div></div>
            <div><SubLabels s="nPr" a="GCD" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("×")}>×</button></div></div>
            <div><SubLabels s="nCr" a="LCM" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("÷")}>÷</button></div></div>

            <div><SubLabels s="" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("1")}>1</button></div></div>
            <div><SubLabels s="" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("2")}>2</button></div></div>
            <div><SubLabels s="" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("3")}>3</button></div></div>
            <div><SubLabels s="Pol" a="Int" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("+")}>+</button></div></div>
            <div><SubLabels s="Rec" a="Intg" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("-")}>-</button></div></div>

            <div><SubLabels s="Rnd" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken("0")}>0</button></div></div>
            <div><SubLabels s="Ran#" a="RanInt" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={() => insertToken(".")}>.</button></div></div>
            <div><SubLabels s="π" a="e" /><div className="casio-key-well"><button type="button" className={`${numBtnCls} text-[14px]`} style={numStyle} onClick={() => insertToken("×10^(", "π", "e")}>×10ˣ</button></div></div>
            <div><SubLabels s="%" a="PreAns" /><div className="casio-key-well"><button type="button" className={`${numBtnCls} text-[15px]`} style={numStyle} onClick={() => insertToken("Ans")}>Ans</button></div></div>
            <div><SubLabels s="≈" /><div className="casio-key-well"><button type="button" className={numBtnCls} style={numStyle} onClick={handleEvaluate}>=</button></div></div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={compact ? "origin-bottom-right" : "shrink-0"}
      style={compact ? { transform: `scale(${scale})` } : undefined}
    >
      {theme.hasWhiteRim && !skinImage ? (
        <div className="casio-shell-580-rim">{shellContent}</div>
      ) : (
        shellContent
      )}
    </div>
  );
}
