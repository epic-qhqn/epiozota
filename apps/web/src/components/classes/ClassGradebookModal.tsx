"use client";

import { FileSpreadsheet, Search, X } from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import type { ClassGradebookResult } from "@/lib/classes/gradebook";

export function ClassGradebookModal({
  classroomId,
  classroomName,
  onClose,
}: {
  classroomId: string | null;
  classroomName: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<ClassGradebookResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "missing" | "low">("all");

  useEffect(() => {
    if (!classroomId) return;
    setLoading(true);
    setData(null);
    fetch(`/api/classes/${classroomId}/gradebook`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [classroomId]);

  useEffect(() => {
    if (!classroomId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [classroomId, onClose]);

  const filteredRows = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.rows.filter((r) => {
      if (q && !r.full_name.toLowerCase().includes(q) && !r.student_code.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === "missing") return r.submitted_count < r.total_items;
      if (filter === "low") return r.avg10 !== null && r.avg10 < 5;
      return true;
    });
  }, [data, query, filter]);

  if (!classroomId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Bảng điểm lớp ${classroomName}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[90vh] rounded-2xl bg-azota-card border border-azota-border shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-azota-borderSubtle bg-azota-tableHead flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-azota-text">
              Bảng điểm tổng hợp - {classroomName}
            </h2>
            <p className="text-xs text-azota-muted">
              Ma trận học sinh x Đề thi &amp; Bài tập đã giao cho lớp (quy đổi thang 10)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api/classes/${classroomId}/gradebook/export-xlsx`}
              className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              style={{ color: "#ffffff" }}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Xuất Excel</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng điểm"
              className="w-9 h-9 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-azota-muted">Đang tải bảng điểm...</div>
          ) : !data ? (
            <div className="py-12 text-center text-sm text-rose-500">Không tải được bảng điểm lớp.</div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle p-3">
                  <div className="text-[11px] text-azota-muted">Sĩ số</div>
                  <div className="text-lg font-bold text-azota-text">{data.summary.student_count}</div>
                </div>
                <div className="rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle p-3">
                  <div className="text-[11px] text-azota-muted">Số đầu điểm</div>
                  <div className="text-lg font-bold text-azota-text">{data.summary.item_count}</div>
                </div>
                <div className="rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle p-3">
                  <div className="text-[11px] text-azota-muted">Hoàn thành TB</div>
                  <div className="text-lg font-bold text-blue-700 dark:text-blue-300">
                    {data.summary.avg_completion_pct}%
                  </div>
                </div>
                <div className="rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle p-3">
                  <div className="text-[11px] text-azota-muted">Điểm TB lớp</div>
                  <div className="text-lg font-bold text-azota-purple">
                    {data.summary.class_avg10 ?? "-"}
                  </div>
                </div>
                <div className="rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle p-3">
                  <div className="text-[11px] text-azota-muted">HS cần chú ý</div>
                  <div className="text-lg font-bold text-rose-700 dark:text-rose-300">
                    {data.summary.at_risk_count}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle p-1 text-xs">
                  {(
                    [
                      { id: "all", label: `Tất cả (${data.rows.length})` },
                      { id: "missing", label: "Có bài chưa nộp" },
                      { id: "low", label: "Điểm TB < 5" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={`h-8 px-3 rounded-lg font-semibold transition ${
                        filter === f.id
                          ? "bg-azota-card text-azota-text shadow-sm"
                          : "text-azota-muted hover:text-azota-text"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-60">
                  <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    aria-label="Tìm học sinh"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm tên, mã học sinh..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text"
                  />
                </div>
              </div>

              {data.columns.length === 0 ? (
                <div className="rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle p-8 text-center text-xs text-azota-muted">
                  Lớp này chưa được giao đề thi hoặc bài tập nào. Hãy vào Cài đặt đề thi hoặc tạo Bài tập và chọn giao cho lớp này.
                </div>
              ) : (
                <div className="rounded-xl border border-azota-border overflow-x-auto">
                  <table className="w-full text-xs border-collapse min-w-[680px]">
                    <thead className="bg-azota-tableHead text-azota-muted">
                      <tr>
                        <th className="px-3 py-2.5 text-left sticky left-0 bg-azota-tableHead z-10 border-r border-azota-borderSubtle min-w-[180px]">
                          Học sinh
                        </th>
                        {data.columns.map((col) => (
                          <th
                            key={col.key}
                            className="px-2.5 py-2.5 text-center border-r border-azota-borderSubtle min-w-[110px]"
                            title={col.title}
                          >
                            <div className="text-[10px] font-bold text-azota-purple uppercase">
                              {col.kind === "exam" ? "Đề thi" : "Bài tập"}
                            </div>
                            <div className="truncate max-w-[120px] text-azota-text font-semibold">
                              {col.title}
                            </div>
                          </th>
                        ))}
                        <th className="px-2.5 py-2.5 text-center border-r border-azota-borderSubtle">
                          Hoàn thành
                        </th>
                        <th className="px-2.5 py-2.5 text-center">Điểm TB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-azota-borderSubtle">
                      {filteredRows.map((r) => (
                        <tr key={r.student_id} className="hover:bg-azota-cardHover/40">
                          <td className="px-3 py-2.5 sticky left-0 bg-azota-card z-10 border-r border-azota-borderSubtle">
                            <div className="font-semibold text-azota-text">{r.full_name}</div>
                            {r.student_code && (
                              <div className="text-[10px] font-mono text-azota-muted">
                                {r.student_code}
                              </div>
                            )}
                          </td>
                          {data.columns.map((col) => {
                            const cell = r.cells[col.key];
                            if (!cell || cell.status === "missing") {
                              return (
                                <td
                                  key={col.key}
                                  className="px-2 py-2.5 text-center border-r border-azota-borderSubtle text-azota-muted"
                                >
                                  Chưa nộp
                                </td>
                              );
                            }
                            if (cell.status === "needs_grading") {
                              return (
                                <td
                                  key={col.key}
                                  className="px-2 py-2.5 text-center border-r border-azota-borderSubtle"
                                >
                                  <Link
                                    href={cell.link}
                                    className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold text-[11px]"
                                  >
                                    Chờ chấm
                                  </Link>
                                </td>
                              );
                            }
                            const sc = cell.score10 ?? 0;
                            const cls =
                              sc >= 8
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : sc >= 6.5
                                  ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                                  : sc >= 5
                                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300";
                            return (
                              <td
                                key={col.key}
                                className="px-2 py-2.5 text-center border-r border-azota-borderSubtle"
                              >
                                <Link
                                  href={cell.link}
                                  className={`px-2 py-0.5 rounded-full font-bold text-[11px] hover:underline ${cls}`}
                                >
                                  {sc}
                                </Link>
                              </td>
                            );
                          })}
                          <td className="px-2.5 py-2.5 text-center border-r border-azota-borderSubtle text-azota-text">
                            {r.submitted_count}/{r.total_items} ({r.completion_pct}%)
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-bold text-azota-purple">
                            {r.avg10 ?? "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
