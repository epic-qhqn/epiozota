"use client";

import { Calculator, Lock, Maximize2, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { CasioCalculator } from "./CasioCalculator";
import { CasioFrame } from "./CasioFrame";
import {
  CALC_MODELS,
  CALC_SKIN_THEMES,
  DEFAULT_EMU_MODELS,
  LOCKED_CALC_MODELS,
  normalizeModelId,
  type CalcModelId,
} from "./casioThemes";

const MODEL_KEY = "epiozota-calc-model";
const THEME_KEY = "epiozota-calc-theme";
const SOUND_KEY = "epiozota-calc-sound";

export function FloatingCasioWidget({ onClose }: { onClose: () => void }) {
  const [minimized, setMinimized] = useState(false);
  const [lastResult, setLastResult] = useState("0");
  const [model, setModel] = useState<CalcModelId>("580vnx");
  const [emuModels, setEmuModels] = useState<Partial<Record<CalcModelId, string | null>>>({
    ...DEFAULT_EMU_MODELS,
  });
  const [themeId, setThemeId] = useState("original");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scale, setScale] = useState(0.82);
  const [vw, setVw] = useState(1280);
  const [vh, setVh] = useState(760);
  const [dragging, setDragging] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [pos, setPos] = useState({ right: 20, bottom: 20 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startRight: number;
    startBottom: number;
  } | null>(null);

  useEffect(() => {
    try {
      const m = localStorage.getItem(MODEL_KEY);
      if (m) setModel(normalizeModelId(m));
      const t = localStorage.getItem(THEME_KEY);
      if (t && CALC_SKIN_THEMES.some((x) => x.id === t)) setThemeId(t);
      const s = localStorage.getItem(SOUND_KEY);
      if (s === "0") setSoundEnabled(false);
    } catch {}
    const onResize = () => {
      setVw(window.innerWidth);
      setVh(window.innerHeight);
    };
    onResize();
    window.addEventListener("resize", onResize);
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
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const activeLabel = CALC_MODELS.find((m) => m.id === model)?.shortLabel || "580VNX";
  const activeEmuId = emuModels[model] || null;
  const activeSwatch = CALC_SKIN_THEMES.find((t) => t.id === themeId)?.swatch || "original";
  const maxScaleW = Math.max(0.45, (vw - 32) / 350);
  const maxScaleH = Math.max(0.45, (vh - 155) / 640);
  const effectiveScale = Math.min(scale, maxScaleW, maxScaleH);
  const frameW = Math.round(330 * effectiveScale);
  const frameH = Math.round(640 * effectiveScale);
  const widgetW = frameW + 24;
  const widgetH = frameH + 110;
  const clampedRight = Math.min(Math.max(8, pos.right), Math.max(8, vw - widgetW - 8));
  const clampedBottom = Math.min(Math.max(8, pos.bottom), Math.max(8, vh - widgetH - 64));

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const maxRight = Math.max(8, window.innerWidth - widgetW - 8);
      const maxBottom = Math.max(8, window.innerHeight - widgetH - 64);
      setPos({
        right: Math.min(maxRight, Math.max(8, dragRef.current.startRight - dx)),
        bottom: Math.min(maxBottom, Math.max(8, dragRef.current.startBottom - dy)),
      });
    };
    const onUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [widgetW, widgetH]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    setDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startRight: clampedRight,
      startBottom: clampedBottom,
    };
  };

  const changeModel = (next: CalcModelId) => {
    setModel(next);
    try {
      localStorage.setItem(MODEL_KEY, next);
    } catch {}
  };

  const changeTheme = (next: string) => {
    setThemeId(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
  };

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  return (
    <>
      {minimized && (
        <div
          className="fixed z-50 flex items-center gap-2 rounded-full bg-azota-card border-2 border-azota-purple px-3.5 py-2 shadow-2xl"
          style={{ right: `${clampedRight}px`, bottom: `${Math.min(pos.bottom, Math.max(8, vh - 80))}px` }}
        >
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="inline-flex items-center gap-2 text-xs font-bold text-azota-text hover:text-azota-purple transition"
            title="Mở rộng máy tính Casio"
          >
            <span
              className="w-6 h-6 rounded-full bg-azota-purple flex items-center justify-center"
              style={{ color: "#ffffff" }}
            >
              <Calculator className="w-3.5 h-3.5" />
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-azota-pill text-azota-muted">
              {activeLabel}
            </span>
            <span className="font-mono max-w-[100px] truncate">{lastResult}</span>
            <Maximize2 className="w-3.5 h-3.5 text-azota-muted" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full text-azota-muted hover:text-rose-500 transition"
            aria-label="Đóng máy tính"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Keep emulator iframe mounted using CSS hidden when minimized to preserve live state */}
      <div
        className={`fixed z-50 flex flex-col items-end gap-1.5 max-w-[calc(100vw-16px)] ${minimized ? "hidden" : ""}`}
        style={{ right: `${clampedRight}px`, bottom: `${clampedBottom}px` }}
      >
        {/* Compact toolbar: models + skin dots + sound + size */}
        <div className="flex flex-wrap items-center justify-end gap-1 rounded-2xl sm:rounded-full bg-azota-card/95 backdrop-blur border border-azota-border px-2 py-1 shadow-xl text-[9.5px] font-bold whitespace-nowrap max-w-[min(440px,calc(100vw-16px))]">
          {CALC_MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => changeModel(m.id)}
              className={`px-2 py-0.5 rounded-full transition ${
                model === m.id ? "bg-azota-purple" : "text-azota-muted hover:text-azota-text"
              }`}
              style={model === m.id ? { color: "#ffffff" } : undefined}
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
              className="hidden sm:inline-flex px-2 py-0.5 rounded-full items-center gap-0.5 text-azota-muted opacity-55 cursor-not-allowed"
            >
              <Lock className="w-2.5 h-2.5" />
              <span>{m.shortLabel}</span>
            </button>
          ))}
          <span className="h-3 w-px bg-azota-borderSubtle mx-0.5" />
          <div className="flex items-center gap-1">
            {CALC_SKIN_THEMES.slice(0, 4).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => changeTheme(t.id)}
                title={t.label}
                className={`w-3.5 h-3.5 rounded-full border ${
                  themeId === t.id ? "ring-2 ring-azota-purple border-white" : "border-white/40"
                }`}
                style={{ background: t.swatch }}
              />
            ))}
          </div>
          <span className="h-3 w-px bg-azota-borderSubtle mx-0.5" />
          <button
            type="button"
            onClick={toggleSound}
            title={soundEnabled ? "Tắt tiếng phím" : "Bật tiếng phím"}
            className="p-0.5 text-azota-muted hover:text-azota-text"
          >
            {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
          </button>
          {[
            { label: "S", val: 0.7 },
            { label: "M", val: 0.82 },
            { label: "L", val: 0.95 },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setScale(opt.val)}
              className={`px-1.5 py-0.5 rounded-full transition ${
                Math.abs(scale - opt.val) < 0.02
                  ? "bg-azota-pill text-azota-text"
                  : "text-azota-muted hover:text-azota-text"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {activeEmuId ? (
          <div className="rounded-2xl bg-azota-card/95 backdrop-blur border border-azota-border shadow-2xl overflow-hidden flex flex-col">
            <div
              onPointerDown={handlePointerDown}
              className="flex items-center justify-between gap-2 px-3 py-1.5 bg-azota-canvas border-b border-azota-borderSubtle cursor-move text-[11px] font-bold text-azota-text"
            >
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{activeLabel} (ROM thật)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setResetNonce((n) => n + 1)}
                  className="p-1 rounded bg-azota-pill hover:bg-azota-cardHover text-azota-muted hover:text-azota-text"
                  title="Khởi động lại máy tính"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="px-2 py-0.5 rounded bg-azota-pill hover:bg-azota-cardHover text-[10px]"
                  title="Thu nhỏ"
                >
                  _
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-0.5 rounded hover:text-rose-500"
                  title="Đóng"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            </div>
            <div className="p-2 flex items-center justify-center bg-transparent">
              <CasioFrame
                emuModelId={activeEmuId}
                modelLabel={`Casio ${activeLabel}`}
                themeColor={themeId === "original" ? "original" : activeSwatch}
                soundEnabled={soundEnabled}
                disablePointerEvents={dragging}
                resetNonce={resetNonce}
                width={frameW}
                height={frameH}
              />
            </div>
          </div>
        ) : (
          <CasioCalculator
            model={model}
            themeId={themeId}
            soundEnabled={soundEnabled}
            compact
            scale={effectiveScale}
            onMinimize={() => setMinimized(true)}
            onClose={onClose}
            onResultChange={setLastResult}
            dragHandleProps={{ onPointerDown: handlePointerDown }}
          />
        )}
      </div>
    </>
  );
}
