"use client";

import React from "react";

export type OmrTemplateId = "a4_120" | "a4_60" | "thpt_2025";

export interface OmrSheetFields {
  title: string;
  examLine: string;
  paperLine: string;
  dateLine: string;
  noteTitle: string;
  note1: string;
  note2: string;
  proctor1: string;
  proctor2: string;
  info1: string;
  info2: string;
  info3: string;
  info4: string;
  info5: string;
  info6: string;
}

export const DEFAULT_OMR_FIELDS: OmrSheetFields = {
  title: "PHIẾU TRẢ LỜI TRẮC NGHIỆM",
  examLine: "Kỳ thi: ........................................................................................",
  paperLine: "Bài thi: ..........................................................",
  dateLine: "Ngày thi: ......./......./20.......",
  noteTitle: "Lưu ý:",
  note1: "- Giữ phiếu phẳng, không bôi bẩn, tẩy xóa, nhàu nát, làm rách, ghi đè lên các ô vuông đen để phần mềm chấm tự động.",
  note2: "- Dùng bút chì (hoặc bút tối màu) tô đậm và kín một ô tròn tương ứng Mã đề, Số báo danh và Đáp án đúng cho từng câu.",
  proctor1: "Họ tên, chữ ký cán bộ coi thi 1",
  proctor2: "Họ tên, chữ ký cán bộ coi thi 2",
  info1: "1. Hội đồng thi: ................................................",
  info2: "2. Điểm thi: ......................................................",
  info3: "3. Phòng thi số: ...............................................",
  info4: "4. Họ và tên thí sinh: .......................................",
  info5: "5. Ngày sinh: ....../....../.......... (Nam/Nữ) ........",
  info6: "6. Chữ ký của thí sinh: ....................................",
};

function BubbleGrid({ cols, label }: { cols: number; label: string }) {
  return (
    <div className="border border-black p-1 text-center">
      <div className="text-[8px] font-bold mb-0.5">{label}</div>
      <div className="flex gap-0.5 justify-center mb-0.5">
        {Array.from({ length: cols }).map((_, c) => (
          <div key={c} className="w-3 h-3 border border-black" />
        ))}
      </div>
      <div className="space-y-0.5">
        {Array.from({ length: 10 }).map((_, d) => (
          <div key={d} className="flex items-center gap-0.5 justify-center">
            <span className="text-[7px] w-2 text-right font-mono">{d}</span>
            {Array.from({ length: cols }).map((__, c) => (
              <span key={c} className="w-2.5 h-2.5 rounded-full border border-black inline-block" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function McqColumn({ start, end }: { start: number; end: number }) {
  const rows = [];
  for (let n = start; n <= end; n++) rows.push(n);
  return (
    <div className="text-[8px]">
      <div className="flex items-center gap-1 pl-4 font-bold text-[7px] mb-0.5">
        <span className="w-3 text-center">A</span>
        <span className="w-3 text-center">B</span>
        <span className="w-3 text-center">C</span>
        <span className="w-3 text-center">D</span>
      </div>
      <div className="space-y-[3px]">
        {rows.map((n) => (
          <div key={n} className="flex items-center gap-1">
            <span className="w-3.5 text-right font-mono text-[7px]">{n}</span>
            {["A", "B", "C", "D"].map((k) => (
              <span key={k} className="w-3 h-3 rounded-full border border-black inline-block" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function OmrSheetPreview({
  template,
  fields,
  examCode,
  questionCount,
  compact = false,
}: {
  template: OmrTemplateId;
  fields: OmrSheetFields;
  examCode?: string;
  questionCount?: number;
  compact?: boolean;
}) {
  const totalMcq =
    template === "a4_120"
      ? Math.max(40, Math.min(120, questionCount || 120))
      : template === "a4_60"
      ? Math.max(20, Math.min(60, questionCount || 60))
      : 40;

  return (
    <div
      className={`bg-white text-black relative select-none font-sans mx-auto ${
        compact ? "p-4 rounded-xl shadow-lg" : "p-6 print:p-4"
      }`}
      style={{ width: compact ? "100%" : "210mm", maxWidth: "100%" }}
    >
      {/* 4 corner black alignment markers */}
      <div className="w-3.5 h-3.5 bg-black absolute top-2.5 left-2.5" />
      <div className="w-3.5 h-3.5 bg-black absolute top-2.5 right-2.5" />
      <div className="w-3.5 h-3.5 bg-black absolute bottom-2.5 left-2.5" />
      <div className="w-3.5 h-3.5 bg-black absolute bottom-2.5 right-2.5" />

      <div className="border border-black/80 p-3 space-y-2.5">
        {/* Title & Header */}
        <div className="text-center font-extrabold tracking-wide text-sm">
          {fields.title}
          {examCode ? <span className="ml-2 text-xs font-mono">(Mã đề: {examCode})</span> : null}
        </div>

        <div className="text-[9px] space-y-0.5 border-b border-black pb-1.5">
          <div className="truncate">{fields.examLine}</div>
          <div className="flex justify-between gap-2">
            <span className="truncate">{fields.paperLine}</span>
            <span className="shrink-0">{fields.dateLine}</span>
          </div>
        </div>

        {/* Info + SBD + Mã đề */}
        <div className="grid grid-cols-[1.5fr_auto] gap-2 items-start">
          <div className="grid grid-cols-[0.75fr_1.25fr] border border-black text-[8px]">
            <div className="border-r border-black flex flex-col">
              <div className="flex-1 border-b border-black p-1.5 text-center font-semibold">
                {fields.proctor1}
              </div>
              <div className="flex-1 p-1.5 text-center font-semibold">
                {fields.proctor2}
              </div>
            </div>
            <div className="p-1.5 space-y-1 leading-tight">
              <div className="truncate">{fields.info1}</div>
              <div className="truncate">{fields.info2}</div>
              <div className="truncate">{fields.info3}</div>
              <div className="truncate">{fields.info4}</div>
              <div className="truncate">{fields.info5}</div>
              <div className="truncate">{fields.info6}</div>
            </div>
          </div>

          <div className="flex gap-1.5">
            <BubbleGrid cols={6} label="SỐ BÁO DANH" />
            <BubbleGrid cols={template === "thpt_2025" ? 4 : 3} label="MÃ ĐỀ" />
          </div>
        </div>

        {/* Note */}
        <div className="text-[8px] leading-snug border border-black/60 p-1.5 bg-neutral-50">
          <div className="font-bold">{fields.noteTitle}</div>
          <div>{fields.note1}</div>
          <div>{fields.note2}</div>
        </div>

        {/* Answer bubbles section */}
        {template === "a4_120" && (
          <div className="grid grid-cols-4 gap-2 pt-1">
            <McqColumn start={1} end={30} />
            <McqColumn start={31} end={60} />
            <McqColumn start={61} end={90} />
            <McqColumn start={91} end={Math.max(120, totalMcq)} />
          </div>
        )}

        {template === "a4_60" && (
          <div className="grid grid-cols-3 gap-3 pt-1">
            <McqColumn start={1} end={20} />
            <McqColumn start={21} end={40} />
            <McqColumn start={41} end={60} />
          </div>
        )}

        {template === "thpt_2025" && (
          <div className="space-y-2.5 pt-1">
            <div>
              <div className="text-[9px] font-bold mb-1">PHẦN I. Trắc nghiệm nhiều phương án lựa chọn (1 - 40)</div>
              <div className="grid grid-cols-4 gap-2">
                <McqColumn start={1} end={10} />
                <McqColumn start={11} end={20} />
                <McqColumn start={21} end={30} />
                <McqColumn start={31} end={40} />
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold mb-1">PHẦN II. Trắc nghiệm Đúng / Sai (Câu 1 - 8)</div>
              <div className="grid grid-cols-4 gap-2 text-[8px]">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((q) => (
                  <div key={q} className="border border-black p-1">
                    <div className="font-bold text-center border-b border-black/50 mb-0.5">Câu {q}</div>
                    {["a", "b", "c", "d"].map((sub) => (
                      <div key={sub} className="flex items-center justify-between px-1">
                        <span className="font-mono">{sub})</span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full border border-black inline-block" /> Đ
                          <span className="w-2.5 h-2.5 rounded-full border border-black inline-block" /> S
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold mb-1">PHẦN III. Trắc nghiệm trả lời ngắn (Câu 1 - 6)</div>
              <div className="grid grid-cols-6 gap-1.5 text-[7px]">
                {[1, 2, 3, 4, 5, 6].map((q) => (
                  <div key={q} className="border border-black p-1 text-center">
                    <div className="font-bold mb-0.5">Câu {q}</div>
                    <div className="flex justify-center gap-0.5 mb-0.5">
                      {[0, 1, 2, 3].map((k) => (
                        <div key={k} className="w-3 h-3 border border-black" />
                      ))}
                    </div>
                    <div className="text-[6px] text-neutral-600">Tô - , 0..9</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between text-[7px] text-neutral-600 pt-1 border-t border-black/40">
          <span>Epiozota OMR Sheet</span>
          <span className="font-mono">v1.0</span>
        </div>
      </div>
    </div>
  );
}
