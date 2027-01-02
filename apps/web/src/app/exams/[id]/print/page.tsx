"use client";

import { Pencil, Printer, RotateCcw, X } from "lucide-react";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  DEFAULT_OMR_FIELDS,
  OmrSheetPreview,
  type OmrSheetFields,
  type OmrTemplateId,
} from "@/components/exam/OmrSheetPreview";
import type { ExamDTO } from "@/lib/types";

const TEMPLATES: { id: OmrTemplateId; group: string; label: string }[] = [
  { id: "thpt_2025", group: "Hay dùng", label: "Mẫu THPT 2025 (TN + Đúng/Sai + Trả lời ngắn - Mã đề 4 số)" },
  { id: "a4_120", group: "Trắc nghiệm A4", label: "Mẫu trắc nghiệm - A4 (120 câu)" },
  { id: "a4_60", group: "Trắc nghiệm A4", label: "Mẫu trắc nghiệm - A4 (60 câu)" },
];

export default function PrintOmrPage() {
  const params = useParams<{ id: string }>();
  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [template, setTemplate] = useState<OmrTemplateId>("a4_120");
  const [fields, setFields] = useState<OmrSheetFields>(DEFAULT_OMR_FIELDS);
  const [draftFields, setDraftFields] = useState<OmrSheetFields>(DEFAULT_OMR_FIELDS);
  const [showEditModal, setShowEditModal] = useState(false);

  useEffect(() => {
    fetch(`/api/exams/${params.id}?edit=1`)
      .then((r) => r.json())
      .then((d) => setExam(d.exam || null))
      .catch(() => {});
  }, [params.id]);

  const openEdit = () => {
    setDraftFields({ ...fields });
    setShowEditModal(true);
  };

  const applyEdit = () => {
    setFields({ ...draftFields });
    setShowEditModal(false);
  };

  const editableKeys: (keyof OmrSheetFields)[] = [
    "title",
    "examLine",
    "paperLine",
    "dateLine",
    "noteTitle",
    "note1",
    "note2",
    "proctor1",
    "proctor2",
    "info1",
    "info2",
    "info3",
    "info4",
    "info5",
    "info6",
  ];

  return (
    <AppShell backHref={`/exams/${params.id}/actions`} backLabel="Quay lại">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-6 print:p-0">
        <div className="print:hidden">
          <h1 className="text-xl font-bold text-azota-text">In đề - Có phiếu trả lời riêng</h1>
          {exam && (
            <p className="text-xs text-azota-muted mt-1">
              Tên đề thi: <span className="text-azota-text">{exam.title}</span> - Mã đề:{" "}
              <span className="font-mono text-purple-700 dark:text-purple-300">{exam.code}</span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] gap-6 items-start">
          <div className="space-y-5">
            <section className="rounded-3xl bg-azota-card border border-azota-border p-5 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-5 print:border-0 print:bg-white print:p-0 print:block">
              {/* Template selector */}
              <div className="print:hidden space-y-3">
                <h2 className="text-sm font-semibold text-azota-text">Chọn mẫu phiếu trả lời</h2>
                <div className="space-y-2">
                  {TEMPLATES.map((t) => (
                    <label
                      key={t.id}
                      className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition ${
                        template === t.id
                          ? "bg-azota-purple/15 border-azota-purple text-white"
                          : "bg-azota-canvas border-azota-border text-azota-muted hover:border-slate-500"
                      }`}
                    >
                      <input
                        type="radio"
                        name="omr-tpl"
                        checked={template === t.id}
                        onChange={() => setTemplate(t.id)}
                        className="mt-0.5 accent-purple-500"
                      />
                      <div className="text-xs leading-relaxed">
                        <div className="text-[10px] uppercase tracking-wide text-azota-muted mb-0.5">
                          {t.group}
                        </div>
                        <div className="font-medium">{t.label}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Live OMR Preview */}
              <div className="space-y-2.5">
                <div className="print:hidden flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-azota-text">Xem trước phiếu</span>
                  <button
                    type="button"
                    onClick={openEdit}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-medium text-purple-700 dark:text-purple-200"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Sửa mẫu
                  </button>
                </div>
                <OmrSheetPreview
                  template={template}
                  fields={fields}
                  examCode={exam?.code}
                  questionCount={exam?.total_questions}
                  compact
                />
              </div>
            </section>
          </div>

          <aside className="print:hidden sticky top-20 rounded-3xl bg-azota-card border border-azota-border p-4 space-y-2.5">
            <div className="text-[11px] font-bold  text-azota-muted px-1">
              In ấn
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full h-10 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center justify-center gap-2 shadow-glowPurple"
            >
              <Printer className="w-4 h-4" /> In phiếu trả lời
            </button>
            <button
              type="button"
              onClick={openEdit}
              className="w-full h-10 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-medium text-azota-text inline-flex items-center justify-center gap-2"
            >
              <Pencil className="w-4 h-4 text-purple-700 dark:text-purple-300" /> Chỉnh sửa nội dung
            </button>
          </aside>
        </div>
      </div>

      {/* Modal: Chỉnh sửa nội dung phiếu trả lời (mirrors Azota screenshots 14-15) */}
      {showEditModal && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 print:hidden"
          onClick={() => setShowEditModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[90vh] rounded-3xl bg-azota-card border border-azota-border shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-azota-borderSubtle flex items-center justify-between">
              <h2 className="text-base font-bold text-azota-text">Chỉnh sửa nội dung phiếu trả lời</h2>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="p-1.5 rounded-xl text-azota-muted hover:text-azota-text"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-5">
              <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
                {editableKeys.map((k) => (
                  <input
                    key={k}
                    value={draftFields[k]}
                    onChange={(e) => setDraftFields((prev) => ({ ...prev, [k]: e.target.value }))}
                    className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3.5 text-xs text-azota-text focus:outline-none focus:border-azota-purple"
                  />
                ))}
              </div>
              <div className="overflow-y-auto max-h-[65vh]">
                <OmrSheetPreview
                  template={template}
                  fields={draftFields}
                  examCode={exam?.code}
                  questionCount={exam?.total_questions}
                  compact
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-azota-borderSubtle flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setDraftFields(DEFAULT_OMR_FIELDS)}
                className="inline-flex items-center gap-1.5 text-xs text-azota-muted hover:text-azota-text"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Đặt lại nội dung
              </button>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="h-9 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-medium text-azota-text"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={applyEdit}
                  className="h-9 px-6 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white shadow-glowPurple"
                >
                  Cập nhật
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
