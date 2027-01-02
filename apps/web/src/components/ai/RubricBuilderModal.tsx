"use client";

import { Bot, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import type {
  RubricCriterion,
  RubricRecord,
  RubricTargetType,
} from "@/lib/ai/rubricTypes";

const TEMPLATES: Array<{
  id: string;
  label: string;
  items: Array<{ label: string; description: string; ratio: number; keywords: string[] }>;
}> = [
  {
    id: "lit-4",
    label: "Ngữ văn - Nghị luận (4 ý)",
    items: [
      { label: "Mở bài & nêu vấn đề", description: "Giới thiệu đúng vấn đề cần nghị luận.", ratio: 0.15, keywords: ["mở bài", "vấn đề"] },
      { label: "Giải thích & phân tích", description: "Lập luận mạch lạc, phân tích đúng trọng tâm.", ratio: 0.35, keywords: ["phân tích", "ý nghĩa"] },
      { label: "Dẫn chứng & mở rộng", description: "Có dẫn chứng thuyết phục, liên hệ thực tế.", ratio: 0.3, keywords: ["dẫn chứng", "liên hệ"] },
      { label: "Kết bài & diễn đạt", description: "Khẳng định lại vấn đề, câu chữ rõ ràng.", ratio: 0.2, keywords: ["kết luận", "bài học"] },
    ],
  },
  {
    id: "hist-3",
    label: "Lịch sử / Địa lí (3 ý)",
    items: [
      { label: "Bối cảnh / nguyên nhân", description: "Nêu đúng bối cảnh lịch sử hoặc nguyên nhân chính.", ratio: 0.3, keywords: ["bối cảnh", "nguyên nhân"] },
      { label: "Nội dung / diễn biến chính", description: "Trình bày đầy đủ các mốc, ý trọng tâm.", ratio: 0.45, keywords: ["diễn biến", "nội dung"] },
      { label: "Ý nghĩa / đánh giá", description: "Rút ra ý nghĩa lịch sử hoặc tác động thực tế.", ratio: 0.25, keywords: ["ý nghĩa", "kết quả"] },
    ],
  },
  {
    id: "short-2",
    label: "Tự luận ngắn (2 ý)",
    items: [
      { label: "Nêu đúng ý chính / công thức", description: "Xác định đúng hướng giải hoặc luận điểm.", ratio: 0.5, keywords: ["ý chính", "công thức"] },
      { label: "Lập luận & kết luận chính xác", description: "Trình bày rõ ràng, kết quả đúng.", ratio: 0.5, keywords: ["kết quả", "lập luận"] },
    ],
  },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function RubricBuilderModal({
  targetType,
  targetId,
  maxPoints,
  questionStem,
  subject,
  initialRubric,
  onSaved,
  onClose,
}: {
  targetType: RubricTargetType;
  targetId: string;
  maxPoints: number;
  questionStem?: string;
  subject?: string;
  initialRubric?: RubricRecord | null;
  onSaved: (rubric: RubricRecord) => void;
  onClose: () => void;
}) {
  const safeMax = Number.isFinite(maxPoints) && maxPoints > 0 ? maxPoints : 10;
  const [tab, setTab] = useState<"manual" | "ai" | "template">("manual");
  const [criteria, setCriteria] = useState<RubricCriterion[]>(() =>
    initialRubric?.criteria?.length
      ? initialRubric.criteria
      : [
          { id: "c_1", label: "Ý chính 1", description: "", points: round2(safeMax / 2), keywords: [] },
          { id: "c_2", label: "Ý chính 2", description: "", points: round2(safeMax - round2(safeMax / 2)), keywords: [] },
        ]
  );
  const [notes, setNotes] = useState(initialRubric?.notes || "");
  const [rawPaste, setRawPaste] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [needKey, setNeedKey] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const totalPoints = useMemo(
    () => round2(criteria.reduce((sum, c) => sum + (Number(c.points) || 0), 0)),
    [criteria]
  );

  const isBalanced = Math.abs(totalPoints - safeMax) <= 0.05;

  const updateRow = (idx: number, patch: Partial<RubricCriterion>) => {
    setCriteria((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const addRow = () => {
    setCriteria((prev) => [
      ...prev,
      {
        id: `c_${Date.now().toString(36).slice(-4)}`,
        label: `Tiêu chí ${prev.length + 1}`,
        description: "",
        points: 0,
        keywords: [],
      },
    ]);
  };

  const removeRow = (idx: number) => {
    setCriteria((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const applyTemplate = (tplId: string) => {
    const tpl = TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    let allocated = 0;
    const rows = tpl.items.map((it, idx) => {
      const pts =
        idx === tpl.items.length - 1
          ? round2(Math.max(0, safeMax - allocated))
          : round2(safeMax * it.ratio);
      allocated += pts;
      return {
        id: `c_${idx + 1}`,
        label: it.label,
        description: it.description,
        points: pts,
        keywords: it.keywords,
      };
    });
    setCriteria(rows);
    setTab("manual");
    setError("");
  };

  const handleExtractWithAi = async () => {
    if (!rawPaste.trim()) {
      setError("Vui lòng dán nội dung đáp án / hướng dẫn chấm.");
      return;
    }
    setExtracting(true);
    setError("");
    setNeedKey(false);
    try {
      const res = await fetch("/api/ai/rubric-extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raw_text: rawPaste,
          max_points: safeMax,
          question_stem: questionStem,
          subject,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "AI_KEY_REQUIRED") setNeedKey(true);
        setError(data.error || "Không tách được ba-rem bằng AI.");
        return;
      }
      if (Array.isArray(data.criteria) && data.criteria.length > 0) {
        setCriteria(data.criteria);
        setTab("manual");
      }
    } catch {
      setError("Lỗi kết nối khi gọi AI tách ba-rem.");
    } finally {
      setExtracting(false);
    }
  };

  const handleSave = async () => {
    const valid = criteria.filter((c) => c.label.trim().length > 0);
    if (valid.length === 0) {
      setError("Cần ít nhất 1 tiêu chí có tên.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/rubrics", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_type: targetType,
          target_id: targetId,
          max_points: safeMax,
          criteria: valid,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không lưu được ba-rem.");
        return;
      }
      onSaved(data.rubric);
      onClose();
    } catch {
      setError("Lỗi kết nối khi lưu ba-rem.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Thiết lập ba-rem chấm điểm"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-azota-card border border-azota-border shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-azota-borderSubtle flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-azota-text">Ma trận / Ba-rem chấm điểm</h2>
            <p className="text-xs text-azota-muted">
              Tổng điểm tối đa: <strong className="text-azota-text">{safeMax}đ</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill inline-flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode tabs */}
        <div className="px-5 pt-3 flex flex-wrap gap-1.5 border-b border-azota-borderSubtle pb-3">
          {(
            [
              { id: "manual" as const, label: "Thủ công" },
              { id: "ai" as const, label: "Dán đáp án AI tách" },
              { id: "template" as const, label: "Mẫu nhanh" },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-9 px-3.5 rounded-lg text-xs font-semibold border transition ${
                tab === t.id
                  ? "bg-azota-blue/15 border-azota-blue text-blue-700 dark:text-blue-200"
                  : "bg-azota-canvas border-azota-borderSubtle text-azota-muted hover:text-azota-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 space-y-1.5">
              <div>{error}</div>
              {needKey && (
                <Link
                  href="/account?tab=ai"
                  className="inline-block underline font-semibold text-blue-700 dark:text-blue-300"
                >
                  Mở Tài khoản &gt; Gemini API Key
                </Link>
              )}
            </div>
          )}

          {tab === "manual" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={`px-2.5 py-1 rounded-full font-semibold border ${
                    isBalanced
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 border-amber-500/30 text-amber-800 dark:text-amber-200"
                  }`}
                >
                  Tổng tiêu chí: {totalPoints} / {safeMax}đ
                </span>
                <button
                  type="button"
                  onClick={addRow}
                  className="h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Thêm ý chấm
                </button>
              </div>

              <div className="space-y-3">
                {criteria.map((c, idx) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={c.label}
                        onChange={(e) => updateRow(idx, { label: e.target.value })}
                        placeholder="Tên tiêu chí (VD: Nêu được luận điểm chính)"
                        className="flex-1 h-9 rounded-lg bg-azota-card border border-azota-border px-3 text-xs font-medium text-azota-text"
                      />
                      <input
                        type="number"
                        step={0.25}
                        min={0}
                        max={safeMax}
                        value={c.points}
                        onChange={(e) => updateRow(idx, { points: Number(e.target.value) || 0 })}
                        className="w-20 h-9 rounded-lg bg-azota-card border border-azota-border px-2 text-xs text-center text-azota-text"
                        title="Điểm tiêu chí"
                      />
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        disabled={criteria.length <= 1}
                        aria-label="Xóa tiêu chí"
                        className="w-9 h-9 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 inline-flex items-center justify-center disabled:opacity-40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <input
                      value={c.description}
                      onChange={(e) => updateRow(idx, { description: e.target.value })}
                      placeholder="Mô tả chi tiết để AI đối chiếu (không bắt buộc)..."
                      className="w-full h-9 rounded-lg bg-azota-card border border-azota-borderSubtle px-3 text-xs text-azota-text"
                    />
                    <input
                      value={(c.keywords || []).join(", ")}
                      onChange={(e) =>
                        updateRow(idx, {
                          keywords: e.target.value
                            .split(",")
                            .map((k) => k.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Từ khóa gợi ý, cách nhau bằng dấu phẩy..."
                      className="w-full h-8 rounded-lg bg-azota-card border border-azota-borderSubtle px-3 text-[11px] text-azota-muted"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs text-azota-muted mb-1">Ghi chú chấm chung (tùy chọn)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="VD: Chấp nhận diễn đạt tương đương nếu đúng bản chất..."
                  className="w-full rounded-lg bg-azota-canvas border border-azota-borderSubtle px-3 py-2 text-xs text-azota-text"
                />
              </div>
            </div>
          )}

          {tab === "ai" && (
            <div className="space-y-3">
              <p className="text-xs text-azota-muted leading-relaxed">
                Dán hướng dẫn chấm / đáp án mẫu từ đề cương hoặc file Word. Hệ thống sẽ dùng Gemini BYOK của bạn để tách thành các tiêu chí có điểm rõ ràng để bạn duyệt lại.
              </p>
              <textarea
                rows={7}
                value={rawPaste}
                onChange={(e) => setRawPaste(e.target.value)}
                placeholder="VD:&#10;- Nêu đúng hoàn cảnh lịch sử năm 1945 (0.5đ)&#10;- Trình bày 2 nội dung chính của chỉ thị (1.0đ)&#10;- Rút ra ý nghĩa thực tiễn (0.5đ)"
                className="w-full rounded-xl bg-azota-canvas border border-azota-border px-3.5 py-2.5 text-xs text-azota-text"
              />
              <button
                type="button"
                disabled={extracting}
                onClick={() => void handleExtractWithAi()}
                className="h-10 px-4 rounded-xl bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-50"
              >
                {extracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
                <span>{extracting ? "Đang tách bằng AI..." : "Tách thành ba-rem tiêu chí"}</span>
              </button>
            </div>
          )}

          {tab === "template" && (
            <div className="space-y-2.5">
              <p className="text-xs text-azota-muted">
                Chọn mẫu có sẵn; điểm sẽ được tự động chia tỷ lệ theo {safeMax}đ.
              </p>
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className="w-full text-left rounded-xl bg-azota-canvas hover:bg-azota-cardHover border border-azota-borderSubtle p-3.5 space-y-1 transition"
                >
                  <div className="text-sm font-semibold text-azota-text">{tpl.label}</div>
                  <div className="text-xs text-azota-muted">
                    {tpl.items.map((it) => it.label).join(" - ")}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-azota-borderSubtle flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-9 px-4 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            style={{ color: "#ffffff" }}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? "Đang lưu..." : "Lưu ba-rem"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
