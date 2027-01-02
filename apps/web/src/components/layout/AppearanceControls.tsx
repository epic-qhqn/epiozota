"use client";

import {
  LayoutPanelLeft,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  PanelRight,
  PanelTop,
  RotateCcw,
  Sun,
} from "lucide-react";
import React from "react";
import {
  AZOTA_PALETTES,
  DEFAULT_UI_PREFERENCES,
  findPalette,
  type UiBorderStrength,
  type UiContentWidth,
  type UiContrast,
  type UiDensity,
  type UiFontSize,
  type UiNavPosition,
  type UiPreferences,
  type UiThemeMode,
} from "@/lib/ui/preferences";

interface AppearanceControlsProps {
  prefs: UiPreferences;
  onChange: (patch: Partial<UiPreferences>) => void;
  onReset: () => void;
  showNavPosition?: boolean;
}

const NAV_OPTIONS: {
  id: UiNavPosition;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "left-rail", label: "Trái (Rail)", desc: "Icon gọn", icon: PanelLeft },
  { id: "right-rail", label: "Phải (Rail)", desc: "Icon phải", icon: PanelRight },
  { id: "left-sidebar", label: "Mở rộng", desc: "Icon + chữ", icon: LayoutPanelLeft },
  { id: "top-bar", label: "Trên cùng", desc: "Thanh ngang", icon: PanelTop },
];

export function AppearanceControls({
  prefs,
  onChange,
  onReset,
  showNavPosition = true,
}: AppearanceControlsProps) {
  const activePalette = findPalette(prefs.accent);

  return (
    <div className="space-y-4">
      {/* 8 Azota Palettes */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs font-semibold text-azota-text">
          <span className="inline-flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-azota-purple" />
            <span>Màu chủ đạo</span>
          </span>
          <span className="text-[11px] font-medium text-azota-muted">{activePalette.label}</span>
        </div>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Màu chủ đạo">
          {AZOTA_PALETTES.map((sw) => {
            const selected = prefs.accent.toLowerCase() === sw.hex.toLowerCase();
            return (
              <button
                key={sw.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={sw.label}
                title={sw.label}
                onClick={() => onChange({ accent: sw.hex })}
                className={`group flex flex-col items-center gap-1 p-1.5 rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
                  selected
                    ? "border-azota-purple bg-azota-purple/10"
                    : "border-transparent hover:bg-azota-canvas"
                }`}
              >
                <span
                  style={{ backgroundColor: sw.hex }}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
                    selected
                      ? "ring-2 ring-azota-text ring-offset-2 ring-offset-azota-card scale-105"
                      : "opacity-90 group-hover:opacity-100"
                  }`}
                >
                  {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                </span>
                <span className="text-[10px] leading-tight text-azota-muted truncate max-w-full">
                  {sw.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Theme Mode */}
      <div className="pt-3 border-t border-azota-borderSubtle space-y-2">
        <div className="text-xs font-semibold text-azota-text">Chế độ hiển thị</div>
        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle"
          role="group"
          aria-label="Chế độ hiển thị"
        >
          {(
            [
              { id: "light", label: "Sáng", icon: Sun },
              { id: "dark", label: "Tối", icon: Moon },
              { id: "system", label: "Hệ thống", icon: Monitor },
            ] as { id: UiThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((m) => {
            const Icon = m.icon;
            const active = prefs.theme === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ theme: m.id })}
                className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
                  active
                    ? "bg-azota-card text-azota-text shadow-sm"
                    : "text-azota-muted hover:text-azota-text"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Navigation Position (Desktop) */}
      {showNavPosition && (
        <div className="pt-3 border-t border-azota-borderSubtle space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-azota-text">Thanh điều hướng (PC)</span>
            <span className="text-[10px] text-azota-muted">Đồng bộ tài khoản</span>
          </div>
          <div
            className="grid grid-cols-2 gap-1.5"
            role="group"
            aria-label="Vị trí thanh điều hướng"
          >
            {NAV_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = prefs.navPosition === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ navPosition: opt.id })}
                  className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-left flex items-center gap-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
                    active
                      ? "bg-azota-purple/10 border-azota-purple text-azota-purple"
                      : "bg-azota-canvas border-azota-borderSubtle text-azota-text hover:border-azota-border"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <div className="text-[11px] font-semibold truncate">{opt.label}</div>
                    <div className="text-[10px] text-azota-muted truncate">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Density */}
      <div className="pt-3 border-t border-azota-borderSubtle flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-azota-text">Mật độ</span>
        <div
          className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle"
          role="group"
          aria-label="Mật độ hiển thị"
        >
          {(
            [
              { id: "compact", label: "Gọn" },
              { id: "comfortable", label: "Vừa" },
              { id: "spacious", label: "Thoáng" },
            ] as { id: UiDensity; label: string }[]
          ).map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={prefs.density === d.id}
              onClick={() => onChange({ density: d.id })}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
                prefs.density === d.id
                  ? "bg-azota-card text-azota-text shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Font Size */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-azota-text">Cỡ chữ</span>
        <div
          className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle"
          role="group"
          aria-label="Cỡ chữ"
        >
          {(
            [
              { id: "sm", label: "Nhỏ" },
              { id: "md", label: "Vừa" },
              { id: "lg", label: "Lớn" },
              { id: "xl", label: "XL" },
            ] as { id: UiFontSize; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={prefs.fontSize === f.id}
              onClick={() => onChange({ fontSize: f.id })}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
                prefs.fontSize === f.id
                  ? "bg-azota-card text-azota-text shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Border Strength */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-azota-text">Độ đậm viền</span>
        <div
          className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle"
          role="group"
          aria-label="Độ đậm viền"
        >
          {(
            [
              { id: "soft", label: "Nhẹ" },
              { id: "md", label: "Vừa" },
              { id: "strong", label: "Đậm" },
            ] as { id: UiBorderStrength; label: string }[]
          ).map((b) => (
            <button
              key={b.id}
              type="button"
              aria-pressed={prefs.border === b.id}
              onClick={() => onChange({ border: b.id })}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
                prefs.border === b.id
                  ? "bg-azota-card text-azota-text shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Text Contrast */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-azota-text">Độ rõ chữ</span>
        <div
          className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle"
          role="group"
          aria-label="Độ rõ chữ"
        >
          {(
            [
              { id: "normal", label: "Thường" },
              { id: "high", label: "Rõ" },
            ] as { id: UiContrast; label: string }[]
          ).map((ct) => (
            <button
              key={ct.id}
              type="button"
              aria-pressed={prefs.contrast === ct.id}
              onClick={() => onChange({ contrast: ct.id })}
              className={`h-8 px-3 rounded-lg text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
                prefs.contrast === ct.id
                  ? "bg-azota-card text-azota-text shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
            >
              {ct.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content Width */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-azota-text shrink-0">Độ rộng</span>
        <div
          className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle"
          role="group"
          aria-label="Độ rộng nội dung"
        >
          {(
            [
              { id: "full", label: "Toàn màn" },
              { id: "boxed", label: "Vừa khung" },
            ] as { id: UiContentWidth; label: string }[]
          ).map((w) => (
            <button
              key={w.id}
              type="button"
              aria-pressed={prefs.width === w.id}
              onClick={() => onChange({ width: w.id })}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
                prefs.width === w.id
                  ? "bg-azota-card text-azota-text shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* Festive Mode */}
      <div className="pt-3 border-t border-azota-borderSubtle flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-azota-text">Giao diện dịp lễ, Tết</span>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.festive}
          aria-label="Bật hoặc tắt giao diện dịp lễ, Tết"
          onClick={() => onChange({ festive: !prefs.festive })}
          className={`w-11 h-6 rounded-full transition relative shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60 ${
            prefs.festive ? "bg-azota-purple" : "bg-slate-500/50"
          }`}
        >
          <span
            className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition ${
              prefs.festive ? "left-[22px]" : "left-0.5"
            }`}
          />
        </button>
      </div>

      {/* Reset defaults */}
      <div className="pt-2 border-t border-azota-borderSubtle flex justify-end">
        <button
          type="button"
          onClick={() => onReset()}
          disabled={JSON.stringify(prefs) === JSON.stringify(DEFAULT_UI_PREFERENCES)}
          className="h-9 px-3 rounded-lg border border-azota-border bg-azota-canvas hover:bg-azota-cardHover text-[11px] font-semibold text-azota-muted hover:text-azota-text inline-flex items-center gap-1.5 transition disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Đặt lại mặc định</span>
        </button>
      </div>
    </div>
  );
}
