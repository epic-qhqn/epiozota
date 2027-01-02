"use client";

import {
  Edit3,
  Landmark,
  Plus,
  Search,
  Bot,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import type { QuestionBankDTO } from "@/lib/types";

const SUBJECTS = [
  "Tổng hợp",
  "Toán học",
  "Vật lí",
  "Hóa học",
  "Sinh học",
  "Ngữ văn",
  "Tiếng Anh",
  "Lịch sử",
  "Địa lí",
  "Tin học",
  "GDCD / GDKTPL",
];

const GRADES = [
  "",
  "Lớp 6",
  "Lớp 7",
  "Lớp 8",
  "Lớp 9",
  "Lớp 10",
  "Lớp 11",
  "Lớp 12",
  "Đại học / Khác",
];

export default function BankPage() {
  const [banks, setBanks] = useState<QuestionBankDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<QuestionBankDTO | null>(null);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("Tổng hợp");
  const [gradeLevel, setGradeLevel] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const loadBanks = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/banks");
      const data = await res.json();
      setBanks(data.banks || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBanks();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter((b) =>
      `${b.name} ${b.subject} ${b.grade_level} ${b.description}`.toLowerCase().includes(q)
    );
  }, [banks, query]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setSubject("Tổng hợp");
    setGradeLevel("");
    setDescription("");
    setShowModal(true);
  };

  const openEdit = (b: QuestionBankDTO) => {
    setEditing(b);
    setName(b.name);
    setSubject(b.subject || "Tổng hợp");
    setGradeLevel(b.grade_level || "");
    setDescription(b.description || "");
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const url = editing ? `/api/banks/${editing.id}` : "/api/banks";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          subject,
          grade_level: gradeLevel,
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không lưu được ngân hàng.");
        if (res.status === 401) window.dispatchEvent(new Event("epiozota:open-auth"));
        return;
      }
      toast.success(editing ? "Đã cập nhật ngân hàng." : "Đã tạo ngân hàng câu hỏi mới.");
      setShowModal(false);
      void loadBanks();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (b: QuestionBankDTO) => {
    if (!confirm(`Xóa ngân hàng "${b.name}" và toàn bộ ${b.question_count ?? 0} câu hỏi bên trong?`)) {
      return;
    }
    const res = await fetch(`/api/banks/${b.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Đã xóa ngân hàng câu hỏi.");
      setBanks((prev) => prev.filter((x) => x.id !== b.id));
    } else {
      toast.error("Không xóa được ngân hàng.");
    }
  };

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-6xl mx-auto px-4 sm:px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-azota-text">Ngân hàng câu hỏi</h1>
            <p className="text-xs text-azota-muted mt-0.5">{banks.length} ngân hàng</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {banks.length > 0 && (
              <div className="relative w-56">
                <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm ngân hàng..."
                  className="w-full h-9 rounded-xl bg-azota-card border border-azota-border pl-9 pr-3 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                />
              </div>
            )}
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5 shadow-glowPurple"
              style={{ color: "#ffffff" }}
            >
              <Plus className="w-4 h-4" /> Tạo ngân hàng mới
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-center text-sm text-azota-muted py-14">Đang tải ngân hàng...</div>
        ) : banks.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-14 text-center space-y-4 shadow-card">
            <div className="w-16 h-16 rounded-full bg-azota-purple/15 border border-dashed border-azota-purple/40 text-azota-purple flex items-center justify-center mx-auto">
              <Landmark className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <div className="text-base font-semibold text-azota-text">
                Bạn chưa có ngân hàng câu hỏi nào
              </div>
              <p className="text-xs text-azota-muted max-w-md mx-auto">
                Tạo ngân hàng để gom câu hỏi từ đề cũ hoặc dán DSL, phân loại mức độ NB/TH/VD/VDC và sinh đề tự động theo ma trận.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold inline-flex items-center gap-1.5 shadow-glowPurple"
              style={{ color: "#ffffff" }}
            >
              <Plus className="w-4 h-4" /> Tạo ngân hàng mới
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
            Không tìm thấy ngân hàng nào khớp từ khóa.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((b) => {
              const lc = b.level_counts || { NB: 0, TH: 0, VD: 0, VDC: 0 };
              return (
                <div
                  key={b.id}
                  className="rounded-2xl bg-azota-card border border-azota-border p-5 flex flex-col justify-between gap-4 shadow-card hover:border-azota-purple/50 transition"
                >
                  <div className="space-y-3 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-azota-text truncate">{b.name}</h3>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          <span className="px-2 py-0.5 rounded-md bg-azota-pill border border-azota-borderSubtle text-[10px] font-medium text-azota-muted">
                            {b.subject || "Tổng hợp"}
                          </span>
                          {b.grade_level && (
                            <span className="px-2 py-0.5 rounded-md bg-azota-pill border border-azota-borderSubtle text-[10px] font-medium text-azota-muted">
                              {b.grade_level}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(b)}
                          title="Sửa ngân hàng"
                          className="p-1.5 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-cardHover"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(b)}
                          title="Xóa ngân hàng"
                          className="p-1.5 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {b.description && (
                      <p className="text-xs text-azota-muted line-clamp-2">{b.description}</p>
                    )}

                    <div className="flex items-center gap-3 text-xs text-azota-text">
                      <span className="font-semibold">{b.question_count ?? 0} câu hỏi</span>
                      <span className="text-azota-muted">·</span>
                      <span className="text-azota-muted">{b.topic_count ?? 0} chuyên đề</span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                        NB: {lc.NB}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400">
                        TH: {lc.TH}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400">
                        VD: {lc.VD}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400">
                        VDC: {lc.VDC}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-azota-borderSubtle grid grid-cols-2 gap-2">
                    <Link
                      href={`/bank/${b.id}`}
                      className="h-9 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center justify-center"
                    >
                      Mở ngân hàng
                    </Link>
                    <Link
                      href={`/bank/${b.id}?tab=matrix`}
                      className="h-9 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1"
                      style={{ color: "#ffffff" }}
                    >
                      <Bot className="w-3.5 h-3.5" /> Sinh đề
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showModal && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowModal(false)}
        >
          <form
            onSubmit={(e) => void handleSave(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">
                {editing ? "Sửa ngân hàng câu hỏi" : "Tạo ngân hàng câu hỏi mới"}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-azota-text">Tên ngân hàng *</label>
                <input
                  autoFocus
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Ngân hàng Toán 12 HK1"
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-purple"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-azota-text">Môn học</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-azota-text">Khối lớp</label>
                  <select
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value)}
                    className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                  >
                    <option value="">Không chọn</option>
                    {GRADES.filter(Boolean).map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-azota-text">Mô tả (tùy chọn)</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ghi chú phạm vi kiến thức..."
                  className="w-full rounded-xl bg-azota-canvas border border-azota-border px-3 py-2 text-xs text-azota-text focus:outline-none focus:border-azota-purple"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="h-9 px-4 rounded-xl bg-azota-pill border border-azota-border text-xs font-medium text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                style={{ color: "#ffffff" }}
              >
                {saving ? "Đang lưu..." : editing ? "Cập nhật" : "Tạo mới"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
