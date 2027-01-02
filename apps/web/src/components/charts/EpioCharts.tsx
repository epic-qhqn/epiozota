"use client";

import React, { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { GradeBandRow, ScoreBucket, ScoreVsTimePoint } from "@/lib/exam/examAnalytics";
import type { CognitiveMasteryRow } from "@/lib/exam/itemAnalysis";

interface ChartTheme {
  c1: string;
  c2: string;
  c3: string;
  c4: string;
  c5: string;
  c6: string;
  grid: string;
  axis: string;
  tooltipBg: string;
  tooltipBorder: string;
  text: string;
  isDark: boolean;
}

const DEFAULT_DARK_THEME: ChartTheme = {
  c1: "#818cf8",
  c2: "#34d399",
  c3: "#fbbf24",
  c4: "#fb7185",
  c5: "#38bdf8",
  c6: "#a78bfa",
  grid: "rgba(54, 69, 99, 0.55)",
  axis: "#9fb0c8",
  tooltipBg: "#1e293b",
  tooltipBorder: "#364563",
  text: "#f1f5f9",
  isDark: true,
};

function readChartTheme(): ChartTheme {
  if (typeof window === "undefined") return DEFAULT_DARK_THEME;
  const el = document.documentElement;
  const isDark = el.dataset.theme !== "light";
  const cs = getComputedStyle(el);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  const gridTuple = v("--az-chart-grid", isDark ? "54 69 99" : "203 213 225");
  const axisTuple = v("--az-chart-axis", isDark ? "159 176 200" : "71 85 105");
  const textTuple = v("--az-text", isDark ? "241 245 249" : "15 23 42");
  return {
    c1: v("--az-chart-1", isDark ? "#818cf8" : "#4f46e5"),
    c2: v("--az-chart-2", isDark ? "#34d399" : "#059669"),
    c3: v("--az-chart-3", isDark ? "#fbbf24" : "#d97706"),
    c4: v("--az-chart-4", isDark ? "#fb7185" : "#dc2626"),
    c5: v("--az-chart-5", isDark ? "#38bdf8" : "#0284c7"),
    c6: v("--az-chart-6", isDark ? "#a78bfa" : "#7c3aed"),
    grid: `rgb(${gridTuple} / ${isDark ? "0.45" : "0.75"})`,
    axis: `rgb(${axisTuple})`,
    tooltipBg: v("--az-chart-tooltip-bg", isDark ? "#1e293b" : "#ffffff"),
    tooltipBorder: v("--az-chart-tooltip-border", isDark ? "#364563" : "#cbd5e1"),
    text: `rgb(${textTuple})`,
    isDark,
  };
}

export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>(DEFAULT_DARK_THEME);

  useEffect(() => {
    setTheme(readChartTheme());
    const obs = new MutationObserver(() => {
      setTheme(readChartTheme());
    });
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent-custom", "style"],
    });
    return () => obs.disconnect();
  }, []);

  return theme;
}

function getBandColor(colorVar: string, t: ChartTheme): string {
  if (colorVar === "--az-chart-2") return t.c2;
  if (colorVar === "--az-chart-5") return t.c5;
  if (colorVar === "--az-chart-3") return t.c3;
  if (colorVar === "--az-chart-4") return t.c4;
  if (colorVar === "--az-chart-6") return t.c6;
  return t.c1;
}

function tooltipStyle(t: ChartTheme): React.CSSProperties {
  return {
    backgroundColor: t.tooltipBg,
    border: `1px solid ${t.tooltipBorder}`,
    borderRadius: "12px",
    color: t.text,
    fontSize: "12px",
    boxShadow: t.isDark
      ? "0 8px 24px -4px rgba(0,0,0,0.45)"
      : "0 8px 24px -4px rgba(15,23,42,0.12)",
  };
}

export function ScoreDistributionBarChart({
  buckets,
  height = 250,
}: {
  buckets: ScoreBucket[];
  height?: number;
}) {
  const t = useChartTheme();
  const hasData = buckets.some((b) => b.count > 0);
  if (!hasData) {
    return (
      <div
        className="flex items-center justify-center text-xs text-azota-muted rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle"
        style={{ height }}
      >
        Chưa có dữ liệu điểm để vẽ biểu đồ.
      </div>
    );
  }
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={buckets} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={{ stroke: t.grid }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: t.isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.05)" }}
            contentStyle={tooltipStyle(t)}
            labelStyle={{ fontWeight: 700, color: t.text, marginBottom: 4 }}
            formatter={(value: unknown, _name: unknown, item: { payload?: ScoreBucket }) => [
              `${Number(value ?? 0)} bài (${item?.payload?.pct ?? 0}%)`,
              "Số lượng",
            ]}
          />
          <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={44}>
            {buckets.map((b, idx) => (
              <Cell
                key={b.label}
                fill={idx >= 8 ? t.c2 : idx >= 5 ? t.c1 : idx >= 3 ? t.c3 : t.c4}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GradeBandDonutChart({
  bands,
  height = 230,
}: {
  bands: GradeBandRow[];
  height?: number;
}) {
  const t = useChartTheme();
  const active = bands.filter((b) => b.count > 0);
  if (active.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-xs text-azota-muted rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle"
        style={{ height }}
      >
        Chưa có dữ liệu xếp loại.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[180px_minmax(0,1fr)] gap-4 items-center">
      <div style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={active}
              dataKey="count"
              nameKey="label"
              innerRadius={52}
              outerRadius={78}
              paddingAngle={2}
              stroke="none"
            >
              {active.map((b) => (
                <Cell key={b.key} fill={getBandColor(b.color_var, t)} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle(t)}
              formatter={(value: unknown, _name: unknown, item: { payload?: GradeBandRow }) => [
                `${Number(value ?? 0)} bài (${item?.payload?.pct ?? 0}%)`,
                item?.payload?.label || "Xếp loại",
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="space-y-2 text-xs">
        {bands.map((b) => (
          <div key={b.key} className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-3 h-3 rounded-sm shrink-0"
                style={{ backgroundColor: getBandColor(b.color_var, t) }}
              />
              <span className="font-semibold text-azota-text">{b.label}</span>
              <span className="text-[11px] text-azota-muted">({b.range_label})</span>
            </div>
            <span className="font-mono font-semibold text-azota-text shrink-0">
              {b.count} <span className="text-azota-muted font-normal">({b.pct}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ScoreVsTimeScatterChart({
  points,
  height = 240,
}: {
  points: ScoreVsTimePoint[];
  height?: number;
}) {
  const t = useChartTheme();
  if (!points.length) {
    return (
      <div
        className="flex items-center justify-center text-xs text-azota-muted rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle"
        style={{ height }}
      >
        Chưa có dữ liệu thời gian làm bài.
      </div>
    );
  }
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 12, right: 16, left: -16, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} />
          <XAxis
            type="number"
            dataKey="duration_min"
            name="Thời gian"
            unit="p"
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={{ stroke: t.grid }}
            tickLine={false}
          />
          <YAxis
            type="number"
            dataKey="score10"
            domain={[0, 10]}
            name="Điểm"
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <ZAxis range={[48, 48]} />
          <Tooltip
            cursor={{ strokeDasharray: "3 3", stroke: t.axis }}
            contentStyle={tooltipStyle(t)}
            formatter={(_val: unknown, _name: unknown, item: { payload?: ScoreVsTimePoint }) => {
              const p = item?.payload;
              if (!p) return ["-", ""];
              return [`${p.score10}/10 · ${p.duration_min} phút`, p.name];
            }}
          />
          <Scatter data={points} fill={t.c5} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CognitiveMasteryBarChart({
  rows,
  height = 220,
}: {
  rows: CognitiveMasteryRow[];
  height?: number;
}) {
  const t = useChartTheme();
  if (!rows.length) {
    return (
      <div
        className="flex items-center justify-center text-xs text-azota-muted rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle"
        style={{ height }}
      >
        Đề chưa gắn nhãn mức độ nhận thức [NB/TH/VD/VDC].
      </div>
    );
  }
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            unit="%"
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={{ stroke: t.grid }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="level"
            width={48}
            tick={{ fill: t.text, fontSize: 12, fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={tooltipStyle(t)}
            formatter={(val: unknown, _name: unknown, item: { payload?: CognitiveMasteryRow }) => [
              `${Number(val ?? 0)}% đúng (${item?.payload?.question_count ?? 0} câu)`,
              "Mức độ",
            ]}
          />
          <Bar dataKey="avg_correct_rate" radius={[0, 8, 8, 0]} maxBarSize={28}>
            {rows.map((r) => (
              <Cell
                key={r.level}
                fill={
                  r.avg_correct_rate >= 75
                    ? t.c2
                    : r.avg_correct_rate >= 45
                      ? t.c3
                      : t.c4
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendAreaChart({
  data,
  height = 240,
  valueLabel = "Điểm TB (hệ 10)",
}: {
  data: { label: string; avg10: number; subtitle?: string; attempts?: number }[];
  height?: number;
  valueLabel?: string;
}) {
  const t = useChartTheme();
  if (!data.length) {
    return (
      <div
        className="flex items-center justify-center text-xs text-azota-muted rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle"
        style={{ height }}
      >
        Chưa đủ dữ liệu để vẽ biểu đồ xu hướng.
      </div>
    );
  }
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 16, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="epioTrendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={t.c1} stopOpacity={t.isDark ? 0.42 : 0.25} />
              <stop offset="95%" stopColor={t.c1} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={{ stroke: t.grid }}
            tickLine={false}
          />
          <YAxis
            domain={[0, 10]}
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={tooltipStyle(t)}
            labelStyle={{ fontWeight: 700, color: t.text, marginBottom: 4 }}
            formatter={(val: unknown, _name: unknown, item: { payload?: { subtitle?: string; attempts?: number } }) => {
              const extra =
                item?.payload?.attempts !== undefined
                  ? ` (${item.payload.attempts} bài)`
                  : item?.payload?.subtitle
                    ? ` - ${item.payload.subtitle}`
                    : "";
              return [`${Number(val ?? 0)}/10${extra}`, valueLabel];
            }}
          />
          <Area
            type="monotone"
            dataKey="avg10"
            stroke={t.c1}
            strokeWidth={2.5}
            fill="url(#epioTrendFill)"
            dot={{ r: 4, fill: t.tooltipBg, stroke: t.c1, strokeWidth: 2 }}
            activeDot={{ r: 6, fill: t.c1, stroke: t.tooltipBg, strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ClassComparisonBarChart({
  data,
  height = 250,
}: {
  data: { name: string; avg10: number; passRate: number; attempts: number }[];
  height?: number;
}) {
  const t = useChartTheme();
  if (!data.length) {
    return (
      <div
        className="flex items-center justify-center text-xs text-azota-muted rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle"
        style={{ height }}
      >
        Chưa có dữ liệu so sánh.
      </div>
    );
  }
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 16, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={{ stroke: t.grid }}
            tickLine={false}
          />
          <YAxis
            yAxisId="left"
            domain={[0, 10]}
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            domain={[0, 100]}
            unit="%"
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tooltipStyle(t)} labelStyle={{ fontWeight: 700, color: t.text }} />
          <Legend wrapperStyle={{ fontSize: "11px", color: t.axis }} />
          <Bar
            yAxisId="left"
            dataKey="avg10"
            name="Điểm TB (hệ 10)"
            fill={t.c1}
            radius={[6, 6, 0, 0]}
            maxBarSize={36}
          />
          <Bar
            yAxisId="right"
            dataKey="passRate"
            name="Tỉ lệ đạt >= 5 (%)"
            fill={t.c2}
            radius={[6, 6, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
