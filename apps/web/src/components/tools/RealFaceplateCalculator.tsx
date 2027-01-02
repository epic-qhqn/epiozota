"use client";

import katex from "katex";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeStats,
  convertBaseN,
  evaluateCasio,
  exprToLatex,
  generateFunctionTable,
  numericalDerivative,
  numericalIntegral,
  solveEquationNumeric,
  type CalcResult,
} from "@/lib/tools/casioCalc";
import { solveLinearSystem, solvePolynomial } from "@/lib/tools/equationSolver";
import type { CalcHistoryEntry } from "./CasioCalculator";

type LcdMode = "menu" | "calc" | "eq" | "table" | "stats" | "base" | "calculus";

interface HotzoneKey {
  id: string;
  label: string;
  rect: [number, number, number, number];
  action: string;
  rounded?: boolean;
}

interface FaceplateSpec {
  src: string;
  aspect: string;
  lcd: [number, number, number, number];
  lcdBg: string;
  shellInset: string;
  shellRadius: string;
  badge: string;
  keys: HotzoneKey[];
}

function buildGridKeys(
  rows: Array<{
    top: number;
    h: number;
    cols: Array<{ left: number; w: number; id: string; label: string; action: string; rounded?: boolean }>;
  }>
): HotzoneKey[] {
  const out: HotzoneKey[] = [];
  for (const r of rows) {
    for (const c of r.cols) {
      out.push({
        id: c.id,
        label: c.label,
        rect: [c.left, r.top, c.w, r.h],
        action: c.action,
        rounded: c.rounded,
      });
    }
  }
  return out;
}

const FACEPLATE_880: FaceplateSpec = {
  src: "/calc-faces/880btg-plus.png",
  aspect: "554 / 1120",
  lcd: [12.5, 16.5, 75, 24.5],
  lcdBg: "linear-gradient(180deg, #dbe6db 0%, #cfdbcf 100%)",
  shellInset: "1.2% 2.5% 1.8% 2.5%",
  shellRadius: "8%",
  badge: "fx-880BTG PLUS",
  keys: buildGridKeys([
    {
      top: 43.2,
      h: 4.4,
      cols: [
        { left: 10, w: 12, id: "on", label: "ON", action: "AC", rounded: true },
        { left: 24.5, w: 11.5, id: "home", label: "HOME", action: "MENU", rounded: true },
      ],
    },
    {
      top: 48.8,
      h: 5.0,
      cols: [
        { left: 9, w: 12, id: "settings", label: "SETTINGS", action: "MODE_DEG", rounded: true },
        { left: 24, w: 12, id: "back", label: "BACK", action: "DEL", rounded: true },
        { left: 40, w: 10, id: "left", label: "LEFT", action: "LEFT", rounded: true },
        { left: 51, w: 11, id: "ok", label: "OK", action: "EQ", rounded: true },
        { left: 63, w: 10, id: "right", label: "RIGHT", action: "RIGHT", rounded: true },
      ],
    },
    {
      top: 56.4,
      h: 4.8,
      cols: [
        { left: 9, w: 11.5, id: "shift", label: "SHIFT", action: "SHIFT", rounded: true },
        { left: 24.5, w: 12, id: "var", label: "VARIABLE", action: "INS:x", rounded: true },
        { left: 39.5, w: 12, id: "func", label: "FUNCTION", action: "MENU:calculus", rounded: true },
        { left: 64.5, w: 12, id: "cat", label: "CATALOG", action: "INS:pi", rounded: true },
        { left: 79.5, w: 12, id: "tools", label: "TOOLS", action: "SD", rounded: true },
      ],
    },
    {
      top: 62.6,
      h: 4.5,
      cols: [
        { left: 9.5, w: 11.5, id: "xkey", label: "x", action: "INS:x", rounded: true },
        { left: 24.5, w: 11.5, id: "frac", label: "/", action: "INS:/", rounded: true },
        { left: 39, w: 11.5, id: "sqrt", label: "sqrt", action: "INS:sqrt(", rounded: true },
        { left: 53.5, w: 11.5, id: "pow", label: "^", action: "INS:^", rounded: true },
        { left: 67.5, w: 11.5, id: "sq", label: "x^2", action: "INS:^2", rounded: true },
        { left: 81.5, w: 11.5, id: "log", label: "log", action: "INS:log(", rounded: true },
      ],
    },
    {
      top: 68.4,
      h: 4.5,
      cols: [
        { left: 9.5, w: 11.5, id: "ans", label: "Ans", action: "INS:Ans", rounded: true },
        { left: 24.5, w: 11.5, id: "sin", label: "sin", action: "INS:sin(", rounded: true },
        { left: 39, w: 11.5, id: "cos", label: "cos", action: "INS:cos(", rounded: true },
        { left: 53.5, w: 11.5, id: "tan", label: "tan", action: "INS:tan(", rounded: true },
        { left: 67.5, w: 11.5, id: "lp", label: "(", action: "INS:(", rounded: true },
        { left: 81.5, w: 11.5, id: "rp", label: ")", action: "INS:)", rounded: true },
      ],
    },
    {
      top: 74.6,
      h: 5.5,
      cols: [
        { left: 9, w: 14, id: "7", label: "7", action: "INS:7", rounded: true },
        { left: 26, w: 14, id: "8", label: "8", action: "INS:8", rounded: true },
        { left: 43, w: 14, id: "9", label: "9", action: "INS:9", rounded: true },
        { left: 60.5, w: 14, id: "del", label: "DEL", action: "DEL", rounded: true },
        { left: 77.5, w: 14, id: "ac", label: "AC", action: "AC", rounded: true },
      ],
    },
    {
      top: 81.0,
      h: 5.5,
      cols: [
        { left: 9, w: 14, id: "4", label: "4", action: "INS:4", rounded: true },
        { left: 26, w: 14, id: "5", label: "5", action: "INS:5", rounded: true },
        { left: 43, w: 14, id: "6", label: "6", action: "INS:6", rounded: true },
        { left: 60.5, w: 14, id: "mul", label: "*", action: "INS:*", rounded: true },
        { left: 77.5, w: 14, id: "div", label: "/", action: "INS:/", rounded: true },
      ],
    },
    {
      top: 87.3,
      h: 5.5,
      cols: [
        { left: 9, w: 14, id: "1", label: "1", action: "INS:1", rounded: true },
        { left: 26, w: 14, id: "2", label: "2", action: "INS:2", rounded: true },
        { left: 43, w: 14, id: "3", label: "3", action: "INS:3", rounded: true },
        { left: 60.5, w: 14, id: "add", label: "+", action: "INS:+", rounded: true },
        { left: 77.5, w: 14, id: "sub", label: "-", action: "INS:-", rounded: true },
      ],
    },
    {
      top: 93.4,
      h: 5.4,
      cols: [
        { left: 9, w: 14, id: "0", label: "0", action: "INS:0", rounded: true },
        { left: 26, w: 14, id: "dot", label: ".", action: "INS:.", rounded: true },
        { left: 43, w: 14, id: "exp", label: "x10^x", action: "INS:*10^", rounded: true },
        { left: 60.5, w: 14, id: "fmt", label: "FORMAT", action: "SD", rounded: true },
        { left: 77.5, w: 14, id: "exe", label: "EXE", action: "EQ", rounded: true },
      ],
    },
  ]),
};

const FACEPLATE_799: FaceplateSpec = {
  src: "/calc-faces/flexio-799vn.png",
  aspect: "520 / 1108",
  lcd: [12, 21.5, 76, 15.8],
  lcdBg: "linear-gradient(180deg, #dde4dd 0%, #d2d9d2 100%)",
  shellInset: "4.2% 2.0% 1.8% 2.0%",
  shellRadius: "6%",
  badge: "Flexio Fx799VN",
  keys: buildGridKeys([
    {
      top: 42.6,
      h: 4.5,
      cols: [
        { left: 10, w: 11, id: "shift", label: "SHIFT", action: "SHIFT", rounded: true },
        { left: 24, w: 11, id: "alpha", label: "ALPHA", action: "INS:x", rounded: true },
        { left: 65, w: 11, id: "menu", label: "MENU", action: "MENU", rounded: true },
        { left: 78.5, w: 11, id: "on", label: "ON", action: "AC", rounded: true },
      ],
    },
    {
      top: 49.8,
      h: 3.6,
      cols: [
        { left: 10, w: 12.5, id: "calc", label: "CALC", action: "EQ" },
        { left: 24.5, w: 12.5, id: "int", label: "INT", action: "MENU:calculus" },
        { left: 63, w: 12.5, id: "xkey", label: "x", action: "INS:x" },
        { left: 77, w: 12.5, id: "optn", label: "OPTN", action: "MENU" },
      ],
    },
    {
      top: 54.7,
      h: 3.6,
      cols: [
        { left: 10, w: 12, id: "frac", label: "/", action: "INS:/" },
        { left: 24, w: 12, id: "sqrt", label: "sqrt", action: "INS:sqrt(" },
        { left: 37.5, w: 12, id: "sq", label: "x^2", action: "INS:^2" },
        { left: 50.5, w: 12, id: "pow", label: "^", action: "INS:^" },
        { left: 64, w: 12, id: "log", label: "log", action: "INS:log(" },
        { left: 77.5, w: 12, id: "ln", label: "ln", action: "INS:ln(" },
      ],
    },
    {
      top: 59.6,
      h: 3.6,
      cols: [
        { left: 10, w: 12, id: "neg", label: "-", action: "INS:-" },
        { left: 24, w: 12, id: "dms", label: "DMS", action: "MODE_DEG" },
        { left: 37.5, w: 12, id: "inv", label: "x^-1", action: "INS:^(-1)" },
        { left: 50.5, w: 12, id: "sin", label: "sin", action: "INS:sin(" },
        { left: 64, w: 12, id: "cos", label: "cos", action: "INS:cos(" },
        { left: 77.5, w: 12, id: "tan", label: "tan", action: "INS:tan(" },
      ],
    },
    {
      top: 64.5,
      h: 3.6,
      cols: [
        { left: 10, w: 12, id: "sto", label: "STO", action: "INS:Ans" },
        { left: 24, w: 12, id: "eng", label: "ENG", action: "SD" },
        { left: 37.5, w: 12, id: "lp", label: "(", action: "INS:(" },
        { left: 50.5, w: 12, id: "rp", label: ")", action: "INS:)" },
        { left: 64, w: 12, id: "sd", label: "S<=>D", action: "SD" },
        { left: 77.5, w: 12, id: "mp", label: "M+", action: "EQ" },
      ],
    },
    {
      top: 70.6,
      h: 5.0,
      cols: [
        { left: 10, w: 14.5, id: "7", label: "7", action: "INS:7" },
        { left: 26.5, w: 14.5, id: "8", label: "8", action: "INS:8" },
        { left: 42.8, w: 14.5, id: "9", label: "9", action: "INS:9" },
        { left: 59, w: 14.5, id: "del", label: "DEL", action: "DEL" },
        { left: 75, w: 14.5, id: "ac", label: "AC", action: "AC" },
      ],
    },
    {
      top: 76.7,
      h: 5.0,
      cols: [
        { left: 10, w: 14.5, id: "4", label: "4", action: "INS:4" },
        { left: 26.5, w: 14.5, id: "5", label: "5", action: "INS:5" },
        { left: 42.8, w: 14.5, id: "6", label: "6", action: "INS:6" },
        { left: 59, w: 14.5, id: "mul", label: "*", action: "INS:*" },
        { left: 75, w: 14.5, id: "div", label: "/", action: "INS:/" },
      ],
    },
    {
      top: 82.9,
      h: 5.0,
      cols: [
        { left: 10, w: 14.5, id: "1", label: "1", action: "INS:1" },
        { left: 26.5, w: 14.5, id: "2", label: "2", action: "INS:2" },
        { left: 42.8, w: 14.5, id: "3", label: "3", action: "INS:3" },
        { left: 59, w: 14.5, id: "add", label: "+", action: "INS:+" },
        { left: 75, w: 14.5, id: "sub", label: "-", action: "INS:-" },
      ],
    },
    {
      top: 89.0,
      h: 5.0,
      cols: [
        { left: 10, w: 14.5, id: "0", label: "0", action: "INS:0" },
        { left: 26.5, w: 14.5, id: "dot", label: ".", action: "INS:." },
        { left: 42.8, w: 14.5, id: "exp", label: "x10^x", action: "INS:*10^" },
        { left: 59, w: 14.5, id: "ans", label: "Ans", action: "INS:Ans" },
        { left: 75, w: 14.5, id: "eq", label: "=", action: "EQ" },
      ],
    },
  ]),
};

const MENU_ITEMS: Array<{ id: Exclude<LcdMode, "menu">; num: string; label: string }> = [
  { id: "calc", num: "1", label: "Tính toán" },
  { id: "eq", num: "2", label: "Phương trình" },
  { id: "table", num: "3", label: "Bảng f(x)" },
  { id: "stats", num: "4", label: "Thống kê" },
  { id: "base", num: "5", label: "Hệ cơ số" },
  { id: "calculus", num: "6", label: "Giải tích" },
];

interface RealFaceplateCalculatorProps {
  variant: "880" | "799";
  themeColor?: string | null;
  customImage?: string | null;
  soundEnabled?: boolean;
  width?: number;
  onResultChange?: (val: string) => void;
  onHistoryChange?: (items: CalcHistoryEntry[]) => void;
}

export function RealFaceplateCalculator({
  variant,
  themeColor,
  customImage,
  soundEnabled = true,
  width = 340,
  onResultChange,
  onHistoryChange,
}: RealFaceplateCalculatorProps) {
  const spec = variant === "880" ? FACEPLATE_880 : FACEPLATE_799;
  const [mode, setMode] = useState<LcdMode>("calc");
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState<CalcResult | null>(null);
  const [ansValue, setAnsValue] = useState(0);
  const [isDeg, setIsDeg] = useState(true);
  const [shift, setShift] = useState(false);
  const [showFraction, setShowFraction] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // Mode 2: Equation
  const [eqType, setEqType] = useState<"quad" | "cubic" | "sys2">("quad");
  const [eqCoeffs, setEqCoeffs] = useState("1, -5, 6");
  const [eqOut, setEqOut] = useState<string[]>([]);

  // Mode 3: Table f(x)
  const [tblExpr, setTblExpr] = useState("x^2-2x+1");
  const [tblStart, setTblStart] = useState("-2");
  const [tblEnd, setTblEnd] = useState("3");
  const [tblStep, setTblStep] = useState("1");

  // Mode 4: Stats
  const [statsInput, setStatsInput] = useState("2, 4, 4, 4, 5, 5, 7, 9");

  // Mode 5: Base-N
  const [baseInput, setBaseInput] = useState("255");
  const [baseFrom, setBaseFrom] = useState<10 | 16 | 2 | 8>(10);

  // Mode 6: Calculus
  const [calExpr, setCalExpr] = useState("x^2");
  const [calOp, setCalOp] = useState<"int" | "deriv" | "solve">("int");
  const [calA, setCalA] = useState("0");
  const [calB, setCalB] = useState("3");
  const [calOut, setCalOut] = useState("");

  const audioCtxRef = useRef<AudioContext | null>(null);

  const playClick = useCallback(() => {
    if (!soundEnabled || typeof window === "undefined") return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AC();
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(620, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(190, ctx.currentTime + 0.03);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    } catch {
      // Ignore audio errors
    }
  }, [soundEnabled]);

  const appendHistory = useCallback(
    (expression: string, formatted: string, numericVal: number) => {
      try {
        const raw = localStorage.getItem("epiozota-calc-history");
        const prev: CalcHistoryEntry[] = raw ? JSON.parse(raw) : [];
        const next: CalcHistoryEntry[] = [
          { expr: expression, result: formatted, value: numericVal },
          ...prev,
        ].slice(0, 30);
        localStorage.setItem("epiozota-calc-history", JSON.stringify(next));
        onHistoryChange?.(next);
      } catch {
        // Ignore storage errors
      }
    },
    [onHistoryChange]
  );

  const runEval = useCallback(() => {
    const clean = expr.trim();
    if (!clean) return;
    try {
      const res = evaluateCasio(clean, isDeg, ansValue);
      setErrorMsg("");
      setResult(res);
      if (Number.isFinite(res.value)) {
        setAnsValue(res.value);
      }
      const outText = showFraction && res.fraction ? res.fraction : res.display;
      onResultChange?.(outText);
      appendHistory(clean, outText, res.value);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Math ERROR");
      setResult(null);
    }
  }, [expr, isDeg, ansValue, showFraction, onResultChange, appendHistory]);

  const handleAction = useCallback(
    (action: string) => {
      playClick();
      if (action === "MENU") {
        setMode((m) => (m === "menu" ? "calc" : "menu"));
        return;
      }
      if (action.startsWith("MENU:")) {
        setMode(action.slice(5) as LcdMode);
        return;
      }
      if (action === "AC") {
        setMode("calc");
        setExpr("");
        setResult(null);
        setErrorMsg("");
        setShift(false);
        return;
      }
      if (action === "DEL") {
        if (mode !== "calc") {
          setMode("menu");
          return;
        }
        setExpr((p) => p.slice(0, -1));
        setErrorMsg("");
        return;
      }
      if (action === "EQ") {
        if (mode === "calc") {
          runEval();
          setShift(false);
        }
        return;
      }
      if (action === "SHIFT") {
        setShift((p) => !p);
        return;
      }
      if (action === "SD") {
        setShowFraction((p) => !p);
        return;
      }
      if (action === "MODE_DEG") {
        setIsDeg((p) => !p);
        return;
      }
      if (action.startsWith("INS:")) {
        let token = action.slice(4);
        // Quick mode pick when on menu
        if (mode === "menu") {
          const picked = MENU_ITEMS.find((it) => it.num === token);
          if (picked) {
            setMode(picked.id);
            return;
          }
          setMode("calc");
        }
        if (shift) {
          if (token === "sin(") token = "asin(";
          else if (token === "cos(") token = "acos(";
          else if (token === "tan(") token = "atan(";
          else if (token === "log(") token = "10^(";
          else if (token === "ln(") token = "e^(";
          else if (token === "sqrt(") token = "cbrt(";
          else if (token === "*") token = "P";
          else if (token === "/") token = "C";
          setShift(false);
        }
        setExpr((p) => p + token);
        setErrorMsg("");
      }
    },
    [playClick, mode, runEval, shift]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem("epiozota-calc-history");
      if (raw) onHistoryChange?.(JSON.parse(raw));
    } catch {}
  }, [onHistoryChange]);

  const exprHtml = useMemo(() => {
    if (!expr) return "";
    try {
      return katex.renderToString(exprToLatex(expr), { throwOnError: false, strict: false });
    } catch {
      return expr;
    }
  }, [expr]);

  const tableRows = useMemo(() => {
    if (mode !== "table") return [];
    return generateFunctionTable(tblExpr, Number(tblStart), Number(tblEnd), Number(tblStep), isDeg);
  }, [mode, tblExpr, tblStart, tblEnd, tblStep, isDeg]);

  const statsRes = useMemo(() => {
    if (mode !== "stats") return null;
    try {
      const nums = statsInput
        .split(/[\s,;]+/)
        .map(Number)
        .filter((n) => Number.isFinite(n));
      return computeStats(nums);
    } catch {
      return null;
    }
  }, [mode, statsInput]);

  const baseRes = useMemo(() => {
    if (mode !== "base") return null;
    try {
      return convertBaseN(baseInput, baseFrom);
    } catch {
      return null;
    }
  }, [mode, baseInput, baseFrom]);

  const runEqSolve = () => {
    try {
      const nums = eqCoeffs
        .split(/[\s,;]+/)
        .map(Number)
        .filter((n) => Number.isFinite(n));
      if (eqType === "sys2") {
        if (nums.length < 6) {
          setEqOut(["Cần 6 hệ số: a1,b1,c1,a2,b2,c2"]);
          return;
        }
        setEqOut(
          solveLinearSystem([
            [nums[0], nums[1], nums[2]],
            [nums[3], nums[4], nums[5]],
          ])
        );
      } else {
        setEqOut(solvePolynomial(nums));
      }
    } catch (e) {
      setEqOut([e instanceof Error ? e.message : "Lỗi hệ số"]);
    }
  };

  const runCalculus = () => {
    try {
      const a = Number(calA);
      const b = Number(calB);
      if (calOp === "int") {
        setCalOut(`I = ${numericalIntegral(calExpr, a, b, isDeg)}`);
      } else if (calOp === "deriv") {
        setCalOut(`f'(${a}) = ${numericalDerivative(calExpr, a, isDeg)}`);
      } else {
        setCalOut(`x = ${solveEquationNumeric(calExpr, a, isDeg)}`);
      }
    } catch (e) {
      setCalOut(e instanceof Error ? e.message : "Math ERROR");
    }
  };

  const displayOutput = errorMsg
    ? errorMsg
    : result
    ? showFraction && result.fraction
      ? result.fraction
      : result.display
    : "0";

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key >= "0" && e.key <= "9") {
      e.preventDefault();
      handleAction(`INS:${e.key}`);
    } else if (["+", "-", "*", "/", "(", ")", ".", "^"].includes(e.key)) {
      e.preventDefault();
      handleAction(`INS:${e.key}`);
    } else if (e.key === "Enter" || e.key === "=") {
      e.preventDefault();
      handleAction("EQ");
    } else if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      handleAction("DEL");
    } else if (e.key === "Escape") {
      e.preventDefault();
      handleAction("AC");
    }
  };

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="relative select-none focus:outline-none focus:ring-2 focus:ring-azota-purple/50 rounded-3xl"
      style={{ width, aspectRatio: spec.aspect }}
      aria-label={spec.badge}
    >
      <img
        src={spec.src}
        alt={spec.badge}
        draggable={false}
        className="w-full h-full object-contain pointer-events-none block"
      />

      {(customImage || (themeColor && themeColor !== "original")) && (
        <div
          className="pointer-events-none absolute"
          style={{
            inset: spec.shellInset,
            borderRadius: spec.shellRadius,
            backgroundColor: customImage ? "transparent" : themeColor || "transparent",
            backgroundImage: customImage ? `url("${customImage}")` : "none",
            backgroundSize: "cover",
            backgroundPosition: "center",
            mixBlendMode: customImage ? "soft-light" : "color",
            opacity: customImage ? 0.5 : 0.42,
          }}
        />
      )}

      {/* Live LCD screen (6 modes powered by mathjs) */}
      <div
        className="absolute flex flex-col px-2 py-1 rounded-sm overflow-hidden shadow-inner"
        style={{
          left: `${spec.lcd[0]}%`,
          top: `${spec.lcd[1]}%`,
          width: `${spec.lcd[2]}%`,
          height: `${spec.lcd[3]}%`,
          background: spec.lcdBg,
          color: "#111a14",
        }}
      >
        <div className="flex items-center justify-between text-[8.5px] font-bold tracking-wider opacity-85 leading-none shrink-0 pb-0.5 border-b border-black/10">
          <div className="flex items-center gap-1">
            {shift && <span className="px-1 bg-[#111a14] text-[#dbe6db] rounded-[2px]">S</span>}
            <span>{isDeg ? "D" : "R"}</span>
            <span className="uppercase">{mode}</span>
          </div>
          <button
            type="button"
            onClick={() => setMode((m) => (m === "menu" ? "calc" : "menu"))}
            className="underline hover:opacity-70"
          >
            {mode === "menu" ? "Đóng" : "Menu"}
          </button>
        </div>

        {mode === "menu" && (
          <div className="grid grid-cols-2 gap-1 pt-1 flex-1 overflow-y-auto text-[9px] font-bold">
            {MENU_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className="rounded border border-black/20 bg-white/35 hover:bg-black/10 px-1.5 py-1 text-left leading-tight"
              >
                <span className="opacity-65 mr-1">{item.num}:</span>
                {item.label}
              </button>
            ))}
          </div>
        )}

        {mode === "calc" && (
          <div className="flex-1 flex flex-col justify-between min-h-0">
            <div className="flex-1 flex items-center overflow-x-auto overflow-y-hidden text-[14px] leading-tight">
              {expr ? (
                <span dangerouslySetInnerHTML={{ __html: exprHtml }} />
              ) : (
                <span className="opacity-45 text-xs font-mono">_</span>
              )}
            </div>
            <div
              className={`text-right font-mono font-bold truncate leading-none ${
                errorMsg ? "text-[11px] text-rose-800" : "text-[17px]"
              }`}
            >
              {displayOutput}
            </div>
          </div>
        )}

        {mode === "eq" && (
          <div className="flex-1 overflow-y-auto text-[9px] space-y-1 pt-1">
            <div className="flex gap-1">
              {(["quad", "cubic", "sys2"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setEqType(k);
                    setEqCoeffs(k === "quad" ? "1, -5, 6" : k === "cubic" ? "1, -6, 11, -6" : "2, 1, 5, 1, -1, 1");
                    setEqOut([]);
                  }}
                  className={`px-1.5 py-0.5 rounded border border-black/20 font-bold ${
                    eqType === k ? "bg-[#111a14] text-[#dbe6db]" : "bg-white/35"
                  }`}
                >
                  {k === "quad" ? "Bậc 2" : k === "cubic" ? "Bậc 3" : "Hệ 2"}
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              <input
                value={eqCoeffs}
                onChange={(e) => setEqCoeffs(e.target.value)}
                className="flex-1 min-w-0 px-1 py-0.5 rounded border border-black/25 bg-white/60 font-mono text-[9px]"
              />
              <button
                type="button"
                onClick={runEqSolve}
                className="px-1.5 py-0.5 rounded bg-[#111a14] text-[#dbe6db] font-bold"
              >
                Giải
              </button>
            </div>
            {eqOut.length > 0 && (
              <div className="font-mono font-bold leading-tight">{eqOut.join(" | ")}</div>
            )}
          </div>
        )}

        {mode === "table" && (
          <div className="flex-1 overflow-y-auto text-[8.5px] space-y-1 pt-1">
            <div className="flex gap-1">
              <input
                value={tblExpr}
                onChange={(e) => setTblExpr(e.target.value)}
                placeholder="f(x)"
                className="flex-1 min-w-0 px-1 py-0.5 rounded border border-black/25 bg-white/60 font-mono"
              />
              <input value={tblStart} onChange={(e) => setTblStart(e.target.value)} className="w-7 px-0.5 rounded border border-black/25 bg-white/60 font-mono text-center" />
              <input value={tblEnd} onChange={(e) => setTblEnd(e.target.value)} className="w-7 px-0.5 rounded border border-black/25 bg-white/60 font-mono text-center" />
              <input value={tblStep} onChange={(e) => setTblStep(e.target.value)} className="w-7 px-0.5 rounded border border-black/25 bg-white/60 font-mono text-center" />
            </div>
            <div className="grid grid-cols-2 gap-x-2 font-mono text-[8.5px]">
              {tableRows.slice(0, 8).map((r, i) => (
                <div key={i} className="flex justify-between border-b border-black/10">
                  <span>{r.x}</span>
                  <span className="font-bold">{r.fx}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {mode === "stats" && (
          <div className="flex-1 overflow-y-auto text-[8.5px] space-y-1 pt-1">
            <input
              value={statsInput}
              onChange={(e) => setStatsInput(e.target.value)}
              className="w-full px-1 py-0.5 rounded border border-black/25 bg-white/60 font-mono"
            />
            {statsRes ? (
              <div className="grid grid-cols-2 gap-x-2 font-mono leading-tight">
                <span>n={statsRes.n}</span>
                <span>Σx={statsRes.sum}</span>
                <span>x̄={statsRes.mean}</span>
                <span>σ={statsRes.popStd}</span>
                <span>s={statsRes.sampleStd}</span>
                <span>[{statsRes.min},{statsRes.max}]</span>
              </div>
            ) : (
              <div className="text-rose-800 font-bold">Lỗi dữ liệu</div>
            )}
          </div>
        )}

        {mode === "base" && (
          <div className="flex-1 overflow-y-auto text-[8.5px] space-y-1 pt-1">
            <div className="flex gap-1">
              <select
                value={baseFrom}
                onChange={(e) => setBaseFrom(Number(e.target.value) as 10 | 16 | 2 | 8)}
                className="px-1 py-0.5 rounded border border-black/25 bg-white/60 font-mono"
              >
                <option value={10}>DEC</option>
                <option value={16}>HEX</option>
                <option value={2}>BIN</option>
                <option value={8}>OCT</option>
              </select>
              <input
                value={baseInput}
                onChange={(e) => setBaseInput(e.target.value)}
                className="flex-1 min-w-0 px-1 py-0.5 rounded border border-black/25 bg-white/60 font-mono"
              />
            </div>
            {baseRes && (
              <div className="font-mono leading-tight space-y-0.5">
                <div>DEC: <b>{baseRes.dec}</b> | HEX: <b>{baseRes.hex}</b></div>
                <div>OCT: <b>{baseRes.oct}</b> | BIN: <b>{baseRes.bin}</b></div>
              </div>
            )}
          </div>
        )}

        {mode === "calculus" && (
          <div className="flex-1 overflow-y-auto text-[8.5px] space-y-1 pt-1">
            <div className="flex gap-1">
              {(["int", "deriv", "solve"] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => {
                    setCalOp(op);
                    setCalOut("");
                  }}
                  className={`px-1.5 py-0.5 rounded border border-black/20 font-bold ${
                    calOp === op ? "bg-[#111a14] text-[#dbe6db]" : "bg-white/35"
                  }`}
                >
                  {op === "int" ? "∫dx" : op === "deriv" ? "d/dx" : "SOLVE"}
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              <input
                value={calExpr}
                onChange={(e) => setCalExpr(e.target.value)}
                placeholder="f(x)"
                className="flex-1 min-w-0 px-1 py-0.5 rounded border border-black/25 bg-white/60 font-mono"
              />
              <input value={calA} onChange={(e) => setCalA(e.target.value)} className="w-8 px-0.5 rounded border border-black/25 bg-white/60 font-mono text-center" />
              {calOp === "int" && (
                <input value={calB} onChange={(e) => setCalB(e.target.value)} className="w-8 px-0.5 rounded border border-black/25 bg-white/60 font-mono text-center" />
              )}
              <button
                type="button"
                onClick={runCalculus}
                className="px-1.5 py-0.5 rounded bg-[#111a14] text-[#dbe6db] font-bold"
              >
                =
              </button>
            </div>
            {calOut && <div className="font-mono font-bold text-[10px]">{calOut}</div>}
          </div>
        )}
      </div>

      {/* Exact transparent click hotzones over every button on the real faceplate */}
      {spec.keys.map((k) => (
        <button
          key={k.id}
          type="button"
          onClick={() => handleAction(k.action)}
          title={k.label}
          aria-label={k.label}
          className={`absolute bg-transparent hover:bg-white/10 active:bg-black/25 active:backdrop-invert-[0.2] transition-colors ${
            k.rounded ? "rounded-full" : "rounded-md"
          }`}
          style={{
            left: `${k.rect[0]}%`,
            top: `${k.rect[1]}%`,
            width: `${k.rect[2]}%`,
            height: `${k.rect[3]}%`,
          }}
        />
      ))}
    </div>
  );
}
