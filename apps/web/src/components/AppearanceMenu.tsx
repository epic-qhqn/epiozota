"use client";

import {
  ALargeSmall,
  Check,
  Contrast,
  Monitor,
  Moon,
  Palette,
  PartyPopper,
  SquareDashed,
  Sun,
  SunMoon,
  type LucideIcon,
} from "lucide-react";
import React, { useEffect, useId, useRef, useState } from "react";
import { updateAppearance, useAppearance } from "@/lib/appearance";
import type { Appearance } from "@/lib/appearance-config";
import { SEASON_LABELS } from "@/lib/season";
import { useSeason } from "./FestiveDecor";

const ACCENT_OPTIONS: { value: Appearance["accent"]; label: string; swatch: string }[] = [
  { value: "ink", label: "Mực xanh", swatch: "#2b3ba6" },
  { value: "night", label: "Biển đêm", swatch: "#25337c" },
  { value: "pine", label: "Rừng thông", swatch: "#1f4a33" },
  { value: "lake", label: "Hồ thu", swatch: "#244a5c" },
  { value: "wine", label: "Rượu vang", swatch: "#561620" },
  { value: "plum", label: "Mận chín", swatch: "#311b44" },
  { value: "coffee", label: "Cà phê", swatch: "#402a1e" },
  { value: "charcoal", label: "Than chì", swatch: "#222733" },
];

interface Option<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

const MODE_OPTIONS: Option<Appearance["mode"]>[] = [
  { value: "light", label: "Sáng", icon: Sun },
  { value: "dark", label: "Tối", icon: Moon },
  { value: "system", label: "Hệ thống", icon: Monitor },
];
const BORDER_OPTIONS: Option<Appearance["border"]>[] = [
  { value: "light", label: "Nhẹ" },
  { value: "normal", label: "Vừa" },
  { value: "bold", label: "Đậm" },
];
const SIZE_OPTIONS: Option<Appearance["size"]>[] = [
  { value: "small", label: "Nhỏ" },
  { value: "normal", label: "Vừa" },
  { value: "large", label: "Lớn" },
];
const CLARITY_OPTIONS: Option<Appearance["clarity"]>[] = [
  { value: "normal", label: "Thường" },
  { value: "high", label: "Rõ" },
];

const FOCUS_RING = "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-azota-blue";

function Heading({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-xs font-semibold text-azota-text">
      <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
      {children}
    </span>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`flex rounded-xl bg-azota-pill dark:bg-azota-canvas p-[3px] text-xs font-medium ${className}`}
    >
      {options.map(({ value: v, label: text, icon: Icon }) => (
        <label
          key={v}
          className={`relative flex-1 h-full flex items-center justify-center gap-1.5 rounded-[9px] cursor-pointer whitespace-nowrap transition ${FOCUS_RING} ${
            v === value
              ? "bg-azota-card dark:bg-azota-pill text-blue-300 shadow-sm"
              : "text-azota-muted hover:text-azota-strong"
          }`}
        >
          <input
            type="radio"
            name={name}
            checked={v === value}
            onChange={() => onChange(v)}
            className="sr-only"
          />
          {Icon && <Icon className="w-4 h-4" strokeWidth={1.8} />}
          {text}
        </label>
      ))}
    </div>
  );
}

function AppearancePanel() {
  const appearance = useAppearance();
  const season = useSeason();
  const accentName = useId();
  const divider = <div className="h-px bg-azota-borderSubtle my-3.5" />;

  return (
    <>
      <Heading icon={Palette}>Màu chủ đạo</Heading>
      <div role="radiogroup" aria-label="Màu chủ đạo" className="grid grid-cols-2 gap-2 mt-2.5">
        {ACCENT_OPTIONS.map(({ value, label, swatch }) => {
          const selected = value === appearance.accent;
          return (
            <label
              key={value}
              className={`relative h-10 px-2.5 flex items-center gap-2 rounded-lg border text-xs font-medium cursor-pointer transition ${FOCUS_RING} ${
                selected
                  ? "border-blue-400 ring-1 ring-blue-400 text-azota-strong"
                  : "border-azota-borderSubtle text-azota-muted hover:border-azota-border hover:text-azota-strong"
              }`}
            >
              <input
                type="radio"
                name={accentName}
                checked={selected}
                onChange={() => updateAppearance({ accent: value })}
                className="sr-only"
              />
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center text-white shrink-0 dark:ring-1 dark:ring-white/25"
                style={{ backgroundColor: swatch }}
              >
                {selected && <Check className="w-3 h-3" strokeWidth={3} />}
              </span>
              {label}
            </label>
          );
        })}
      </div>

      {divider}

      <Heading icon={SunMoon}>Chế độ hiển thị</Heading>
      <Segmented
        label="Chế độ hiển thị"
        options={MODE_OPTIONS}
        value={appearance.mode}
        onChange={(mode) => updateAppearance({ mode })}
        className="h-12 mt-2.5"
      />

      {divider}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Heading icon={SquareDashed}>Độ đậm viền</Heading>
          <Segmented
            label="Độ đậm viền"
            options={BORDER_OPTIONS}
            value={appearance.border}
            onChange={(border) => updateAppearance({ border })}
            className="h-10 w-[56%]"
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Heading icon={ALargeSmall}>Cỡ chữ</Heading>
          <Segmented
            label="Cỡ chữ"
            options={SIZE_OPTIONS}
            value={appearance.size}
            onChange={(size) => updateAppearance({ size })}
            className="h-10 w-[56%]"
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Heading icon={Contrast}>Độ rõ chữ</Heading>
          <Segmented
            label="Độ rõ chữ"
            options={CLARITY_OPTIONS}
            value={appearance.clarity}
            onChange={(clarity) => updateAppearance({ clarity })}
            className="h-10 w-[56%]"
          />
        </div>
      </div>

      {divider}

      <label className="flex items-center justify-between gap-3 cursor-pointer">
        <span>
          <Heading icon={PartyPopper}>Giao diện dịp lễ, Tết</Heading>
          <span className="block mt-0.5 pl-[1.375rem] text-[0.6875rem] text-azota-muted">
            {season ? `Đang là dịp ${SEASON_LABELS[season]}` : "Tự hiện khi đến dịp lễ"}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={appearance.festive}
          onChange={(e) => updateAppearance({ festive: e.target.checked })}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className={`w-[38px] h-[22px] rounded-full p-0.5 shrink-0 transition peer-focus-visible:ring-2 peer-focus-visible:ring-azota-blue peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-azota-card ${
            appearance.festive ? "bg-azota-blue" : "bg-azota-toggle"
          }`}
        >
          <span
            className={`block w-[18px] h-[18px] rounded-full bg-white shadow transition ${
              appearance.festive ? "translate-x-4" : ""
            }`}
          />
        </span>
      </label>
    </>
  );
}

/** Nút bảng màu: ở cuối thanh bên trái ("rail"), hoặc trên đầu những trang không có thanh đó ("header"). */
export function AppearanceMenu({
  placement,
  className = "",
}: {
  placement: "rail" | "header";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const rail = placement === "rail";

  return (
    <div ref={rootRef} className={`relative shrink-0 ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Giao diện"
        aria-label="Giao diện"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={
          rail
            ? `w-11 h-11 rounded-xl flex items-center justify-center text-white transition ${
                open ? "bg-white/20" : "bg-white/10 hover:bg-white/20"
              }`
            : "p-2 rounded-lg text-azota-muted hover:text-azota-strong hover:bg-azota-overlay/5 transition"
        }
      >
        <Palette className={rail ? "w-5 h-5" : "w-[18px] h-[18px]"} strokeWidth={1.8} />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Giao diện"
          className={`z-50 w-[21.25rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-azota-card border border-azota-borderSubtle p-5 shadow-2xl ${
            rail
              ? "fixed left-4 bottom-[4.25rem] max-h-[calc(100vh-5rem)]"
              : "absolute right-0 top-full mt-2 max-h-[calc(100vh-5rem)]"
          }`}
        >
          <AppearancePanel />
        </div>
      )}
    </div>
  );
}
