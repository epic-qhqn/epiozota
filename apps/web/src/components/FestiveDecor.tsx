"use client";

import React, { useSyncExternalStore } from "react";
import { useAppearance } from "@/lib/appearance";
import { getSeason, type Season } from "@/lib/season";

const noSubscribe = () => () => {};

/** Trả về null khi dựng trang trên máy chủ, vì ngày lúc build khác ngày người dùng mở trang. */
export function useSeason(): Season | null {
  return useSyncExternalStore(noSubscribe, () => getSeason(new Date()), () => null);
}

const DOTS: [number, number, number][] = [
  [12, 30, 1.2], [58, 62, 1], [30, 118, 1.4], [64, 168, 1.1], [9, 214, 1], [45, 262, 1.3],
  [20, 318, 1.1], [62, 352, 1.4], [34, 402, 1], [8, 446, 1.3], [55, 478, 1],
];

const pine = (x: number, base: number, s: number) =>
  `M${x} ${base - 46 * s}l${9 * s} ${15 * s}h${-4 * s}l${8 * s} ${14 * s}h${-5 * s}l${9 * s} ${15 * s}h${-34 * s}l${9 * s} ${-15 * s}h${-5 * s}l${8 * s} ${-14 * s}h${-4 * s}z`;

function Blossom({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={0} cy={-r} r={r * 0.78} fill={color} transform={`rotate(${a})`} />
      ))}
      <circle r={r * 0.5} fill="#f59e0b" />
    </g>
  );
}

const STAR = "M0-6 1.76-2.43 5.7-1.85 2.85.93 3.53 4.85 0 3 -3.53 4.85-2.85.93-5.7-1.85-1.76-2.43z";

/** Hình trang trí nằm sau các nút của thanh bên trái. */
export function FestiveDecor() {
  const { festive } = useAppearance();
  const season = useSeason();
  if (!festive || !season) return null;

  return (
    <div aria-hidden data-season={season} className="absolute inset-0 overflow-hidden pointer-events-none">
      {season !== "national" && (
        <svg viewBox="0 0 72 500" className="absolute top-0 left-0 w-full">
          {DOTS.map(([x, y, r]) => (
            <circle key={y} cx={x} cy={y} r={r} fill={season === "tet" ? "#fbcfe8" : "#fff"} opacity={0.75} />
          ))}
        </svg>
      )}
      {season === "winter" && (
        <svg viewBox="0 0 72 90" className="absolute bottom-0 left-0 w-full">
          <path d={pine(14, 82, 1)} fill="#fff" opacity={0.2} />
          <path d={pine(60, 80, 0.8)} fill="#fff" opacity={0.16} />
          <path d={pine(38, 84, 1.25)} fill="#fff" opacity={0.13} />
          <path d="M0 80q12-8 26-3t26-2 20 2v13H0z" fill="#fff" opacity={0.9} />
        </svg>
      )}
      {season === "tet" && (
        <svg viewBox="0 0 72 120" className="absolute bottom-0 left-0 w-full">
          <path d="M-2 120Q22 96 18 66M14 98Q34 92 46 74M6 110Q40 112 62 98" stroke="#fff" strokeOpacity={0.35} strokeWidth={2} fill="none" />
          <Blossom x={18} y={64} r={4.5} color="#f9a8d4" />
          <Blossom x={47} y={72} r={4} color="#fde047" />
          <Blossom x={63} y={97} r={4.5} color="#f9a8d4" />
          <Blossom x={10} y={88} r={3.5} color="#fde047" />
          <Blossom x={36} y={109} r={4} color="#fde047" />
        </svg>
      )}
      {season === "national" && (
        <svg viewBox="0 0 72 500" className="absolute top-0 left-0 w-full">
          {DOTS.map(([x, y, r]) => (
            <path key={y} d={STAR} transform={`translate(${x} ${y}) scale(${r * 0.75})`} fill="#facc15" opacity={0.7} />
          ))}
        </svg>
      )}
    </div>
  );
}
