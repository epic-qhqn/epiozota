"use client";

import { Calculator, Maximize2, Volume2, VolumeX, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { CasioCalculator } from "./CasioCalculator";
import { CasioFrame } from "./CasioFrame";
import { RealFaceplateCalculator } from "./RealFaceplateCalculator";
import {
  CALC_MODELS,
  CALC_SKIN_THEMES,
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
  const [emuModels, setEmuModels] = useState<Partial<Record<CalcModelId, string | null>>>({});
  const [faceplates, setFaceplates] = useState<Partial<Record<CalcModelId, "880" | "799" | null>>>({});
  const [themeId, setThemeId] = useState("original");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scale, setScale] = useState(0.82);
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
    fetch("/api/calc-emu/models")
      .then((r) => r.json())
      .then((d) => {
        if (d?.models) setEmuModels(d.models);
        if (d?.faceplates) setFaceplates(d.faceplates);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const maxRight = Math.max(12, window.innerWidth - 160);
      const maxBottom = Math.max(12, window.innerHeight - 100);
      setPos({
        right: Math.min(maxRight, Math.max(12, dragRef.current.startRight - dx)),
        bottom: Math.min(maxBottom, Math.max(12, dragRef.current.startBottom - dy)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startRight: pos.right,
      startBottom: pos.bottom,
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

  const activeLabel = CALC_MODELS.find((m) => m.id === model)?.shortLabel || "580VNX";
  const activeEmuId = emuModels[model] || null;
  const activeSwatch = CALC_SKIN_THEMES.find((t) => t.id === themeId)?.swatch || "original";

  return (
    <>
      {minimized && (
        <div
          className="fixed z-50 flex items-center gap-2 rounded-full bg-azota-card border-2 border-azota-purple px-3.5 py-2 shadow-2xl"
          style={{ right: `${pos.right}px`, bottom: `${pos.bottom}px` }}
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
        className={`fixed z-50 flex flex-col items-end gap-1.5 ${minimized ? "hidden" : ""}`}
        style={{ right: `${pos.right}px`, bottom: `${pos.bottom}px` }}
      >
        {/* Compact toolbar: 5 models + skin dots + sound + size */}
        <div className="flex flex-wrap items-center justify-end gap-1 rounded-full bg-azota-card/95 backdrop-blur border border-azota-border px-2 py-1 shadow-xl text-[9.5px] font-bold max-w-[440px]">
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
                width={Math.round(330 * scale)}
                height={Math.round(640 * scale)}
              />
            </div>
          </div>
        ) : faceplates[model] ? (
          <div className="rounded-2xl bg-azota-card/95 backdrop-blur border border-azota-border shadow-2xl overflow-hidden flex flex-col">
            <div
              onPointerDown={handlePointerDown}
              className="flex items-center justify-between gap-2 px-3 py-1.5 bg-azota-canvas border-b border-azota-borderSubtle cursor-move text-[11px] font-bold text-azota-text"
            >
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span>{activeLabel} (Mặt máy gốc)</span>
                {model === "880plus" && (
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        "https://fx880btgplus.bitexedu.com/",
                        "fx880btgplus",
                        "width=460,height=780,noopener,noreferrer"
                      )
                    }
                    className="px-1.5 py-0.5 rounded bg-azota-pill hover:bg-azota-cardHover text-[9.5px] font-bold text-blue-500"
                    title="Mở bản web chính chủ Bitex"
                  >
                    Bitex ↗
                  </button>
                )}
              </span>
              <span className="inline-flex items-center gap-1">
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
              <RealFaceplateCalculator
                variant={faceplates[model]!}
                themeColor={themeId === "original" ? "original" : activeSwatch}
                soundEnabled={soundEnabled}
                width={Math.round(330 * scale)}
                onResultChange={setLastResult}
              />
            </div>
          </div>
        ) : (
          <CasioCalculator
            model={model}
            themeId={themeId}
            soundEnabled={soundEnabled}
            compact
            scale={scale}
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
