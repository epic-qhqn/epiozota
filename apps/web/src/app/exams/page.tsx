"use client";

import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  CopyPlus,
  Download,
  Edit3,
  ExternalLink,
  Folder,
  FolderPlus,
  Landmark,
  LayoutGrid,
  List,
  MoreVertical,
  Plus,
  QrCode,
  Search,
  Settings2,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";

interface MyExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  status: "draft" | "published";
  access_mode: string;
  total_questions: number;
  attempt_count: number;
  folder_id?: string | null;
  updated_at: string;
  created_at: string;
}

interface FolderItem {
  id: string;
  name: string;
  exam_count: number;
}

export default function MyExamsPage() {
  const [exams, setExams] = useState<MyExam[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrExam, setQrExam] = useState<MyExam | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [menuExamId, setMenuExamId] = useState<string | null>(null);
  const [moveExam, setMoveExam] = useState<MyExam | null>(null);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string>("");
  const [moving, setMoving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkMoveMode, setBulkMoveMode] = useState(false);
  const [sortKey, setSortKey] = useState<"title" | "attempt_count" | "status" | "total_questions" | "updated_at">("updated_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "title" ? "asc" : "desc");
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Xóa ${selectedIds.size} đề đã chọn? Thao tác này không thể hoàn tác.`)) return;
    for (const id of Array.from(selectedIds)) {
      await fetch(`/api/exams/${id}`, { method: "DELETE" });
    }
    setSelectedIds(new Set());
    load();
  };

  const openBulkMoveModal = () => {
    if (selectedIds.size === 0) return;
    setBulkMoveMode(true);
    setMoveTargetFolderId("");
    setMoveExam({
      id: "__bulk__",
      code: "",
      title: `${selectedIds.size} đề đã chọn`,
      subject: "",
      duration_min: 0,
      status: "draft",
      access_mode: "link",
      total_questions: 0,
      attempt_count: 0,
      updated_at: "",
      created_at: "",
    });
  };

  const openMoveModal = (ex: MyExam) => {
    setBulkMoveMode(false);
    setMoveExam(ex);
    setMoveTargetFolderId(ex.folder_id || "");
    setMenuExamId(null);
  };

  const handleMoveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveExam) return;
    setMoving(true);
    try {
      const targetIds = bulkMoveMode ? Array.from(selectedIds) : [moveExam.id];
      for (const id of targetIds) {
        await fetch(`/api/exams/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folder_id: moveTargetFolderId || null }),
        });
      }
      setMoveExam(null);
      setBulkMoveMode(false);
      setSelectedIds(new Set());
      load();
    } finally {
      setMoving(false);
    }
  };

  const handleDeleteFolder = async (f: FolderItem) => {
    if (!confirm(`Xóa thư mục "${f.name}"? Các đề bên trong sẽ được chuyển về Tất cả (không bị xóa).`)) return;
    const res = await fetch(`/api/folders?id=${encodeURIComponent(f.id)}`, { method: "DELETE" });
    if (res.ok) {
      if (activeFolderId === f.id) setActiveFolderId(null);
      load();
    }
  };

  const handleRenameFolder = async (f: FolderItem) => {
    const next = prompt("Tên thư mục mới:", f.name);
    if (!next || !next.trim() || next.trim() === f.name) return;
    const res = await fetch("/api/folders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: f.id, name: next.trim() }),
    });
    if (res.ok) load();
  };

  const load = async () => {
    setLoading(true);
    try {
      const [er, fr] = await Promise.all([
        fetch("/api/exams?scope=mine").then((r) => r.json()),
        fetch("/api/folders").then((r) => r.json()),
      ]);
      setExams(er.exams || []);
      setFolders(fr.folders || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    try {
      const q = new URLSearchParams(window.location.search).get("q");
      if (q) setQuery(q);
    } catch {}
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = exams.filter((ex) => {
      const matchFolder = activeFolderId ? ex.folder_id === activeFolderId : true;
      const matchQuery = !q || ex.title.toLowerCase().includes(q) || ex.code.toLowerCase().includes(q);
      return matchFolder && matchQuery;
    });
    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === "title") return a.title.localeCompare(b.title, "vi") * dir;
      if (sortKey === "status") return a.status.localeCompare(b.status) * dir;
      if (sortKey === "attempt_count") return (a.attempt_count - b.attempt_count) * dir;
      if (sortKey === "total_questions") return (a.total_questions - b.total_questions) * dir;
      return (new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime()) * dir;
    });
  }, [exams, activeFolderId, query, sortKey, sortDir]);

  const allVisibleSelected = filtered.length > 0 && filtered.every((ex) => selectedIds.has(ex.id));
  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((ex) => ex.id)));
    }
  };

  const createFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;
    const res = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: folderName.trim() }),
    });
    if (res.ok) {
      setFolderName("");
      setShowNewFolder(false);
      load();
    }
  };

  const copyShare = (ex: MyExam) => {
    navigator.clipboard.writeText(`${window.location.origin}/exam/${ex.code}`);
    setCopiedId(ex.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDelete = async (ex: MyExam) => {
    if (!confirm(`Xóa đề "${ex.title}"?`)) return;
    const res = await fetch(`/api/exams/${ex.id}`, { method: "DELETE" });
    if (res.ok) setExams((prev) => prev.filter((item) => item.id !== ex.id));
  };

  const handleDuplicate = async (ex: MyExam) => {
    setMenuExamId(null);
    const res = await fetch(`/api/exams/${ex.id}/duplicate`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error || "Không nhân bản được đề thi.");
      return;
    }
    toast.success("Đã nhân bản đề thi thành bản nháp.");
    load();
  };

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Top action bar matching Azota document-management screenshot */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm đề thi, thư mục"
              className="w-full h-10 rounded-xl bg-azota-card border border-azota-border pl-9 pr-3 text-sm text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/bank"
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text transition"
            >
              <Landmark className="w-4 h-4 text-azota-muted" />
              <span>Từ ngân hàng chung</span>
            </Link>
            <button
              onClick={() => setShowNewFolder(true)}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text transition"
            >
              <FolderPlus className="w-4 h-4 text-azota-muted" />
              <span>Tạo thư mục</span>
            </button>
            <Link
              href="/exams/new"
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white shadow-glowPurple transition"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo đề thi</span>
            </Link>
          </div>
        </div>

        {/* Recently created strip matching Azota screenshot */}
        {!activeFolderId && !query.trim() && exams.length > 0 && (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-azota-muted">Mới tạo gần đây</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {exams.slice(0, 3).map((ex) => (
                <Link
                  key={`recent-${ex.id}`}
                  href={`/exams/${ex.id}/edit`}
                  className="rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border px-4 py-3 flex items-center gap-3 transition"
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0 text-xs font-bold">
                    {ex.code.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-azota-text truncate">{ex.title}</div>
                    <div className="text-[11px] text-azota-muted truncate">
                      {ex.total_questions} câu · {ex.attempt_count} lượt làm
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Subheader + view switch */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-azota-text">
            <button
              onClick={() => setActiveFolderId(null)}
              className={activeFolderId ? "text-azota-muted hover:text-azota-text" : "text-azota-text"}
            >
              Tất cả
            </button>
            {activeFolderId && (
              <>
                <span className="text-azota-muted">/</span>
                <span>{folders.find((f) => f.id === activeFolderId)?.name}</span>
              </>
            )}
          </div>
          <div className="inline-flex rounded-lg bg-azota-card border border-azota-border p-0.5">
            <button
              onClick={() => setViewMode("list")}
              className={`p-1.5 rounded-md ${viewMode === "list" ? "bg-azota-pill text-azota-text" : "text-azota-muted"}`}
              title="Dạng danh sách"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-md ${viewMode === "grid" ? "bg-azota-pill text-azota-text" : "text-azota-muted"}`}
              title="Dạng lưới"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Folders row with rename/delete actions */}
        {!activeFolderId && folders.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {folders.map((f) => (
              <div
                key={f.id}
                className="group inline-flex items-center gap-2 pl-4 pr-2 py-2 rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-sm text-azota-text transition"
              >
                <button
                  onClick={() => setActiveFolderId(f.id)}
                  className="inline-flex items-center gap-2.5"
                >
                  <Folder className="w-4 h-4 text-purple-400" />
                  <span className="font-medium">{f.name}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-azota-pill text-[10px] text-azota-muted">
                    {f.exam_count}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRenameFolder(f)}
                  className="p-1 rounded-lg text-azota-muted hover:text-azota-text opacity-0 group-hover:opacity-100 transition"
                  title="Đổi tên thư mục"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteFolder(f)}
                  className="p-1 rounded-lg text-azota-muted hover:text-rose-300 opacity-0 group-hover:opacity-100 transition"
                  title="Xóa thư mục"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Bulk action bar when exams are checked */}
        {selectedIds.size > 0 && (
          <div className="rounded-2xl bg-azota-purple/15 border border-azota-purple/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-purple-700 dark:text-purple-200">
              Đã chọn {selectedIds.size} đề thi
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openBulkMoveModal}
                className="h-8 px-3 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
              >
                <Folder className="w-3.5 h-3.5 text-purple-700 dark:text-purple-300" /> Chuyển vào thư mục
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="h-8 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-medium text-rose-700 dark:text-rose-200 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Xóa hàng loạt
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="h-8 px-2.5 rounded-xl text-xs text-azota-muted hover:text-azota-text"
              >
                Bỏ chọn
              </button>
            </div>
          </div>
        )}

        {/* Table / Grid matching Azota screenshot 2 */}
        {loading ? (
          <div className="text-sm text-azota-muted py-12 text-center">Đang tải danh sách...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-12 text-center space-y-3">
            <p className="text-sm text-azota-muted">
              Chưa có đề thi nào khớp bộ lọc (hoặc bạn chưa đăng nhập).
            </p>
            <Link
              href="/exams/new"
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white"
            >
              <Plus className="w-4 h-4" /> Tạo đề thi đầu tiên
            </Link>
          </div>
        ) : viewMode === "list" ? (
          <div className="space-y-3">
            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-2.5">
              {filtered.map((ex) => (
                <div
                  key={`m-ex-${ex.id}`}
                  className={`rounded-2xl bg-azota-card border p-4 space-y-2.5 shadow-card ${
                    selectedIds.has(ex.id) ? "border-azota-purple bg-azota-purple/5" : "border-azota-border"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(ex.id)}
                        onChange={() => toggleSelect(ex.id)}
                        className="mt-1 rounded accent-purple-500 cursor-pointer shrink-0"
                        aria-label={`Chọn ${ex.title}`}
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/exams/${ex.id}/edit`}
                          className="text-sm font-semibold text-azota-text block leading-snug"
                        >
                          {ex.title}
                        </Link>
                        <div className="text-[11px] text-azota-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono text-azota-purple">{ex.code}</span>
                          <span>·</span>
                          <span>{ex.total_questions} câu</span>
                          <span>·</span>
                          <Link href={`/exams/${ex.id}/attempts`} className="hover:underline">
                            {ex.attempt_count} lượt làm
                          </Link>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                        ex.status === "published"
                          ? "bg-emerald-500/20 text-emerald-500"
                          : "bg-amber-500/20 text-amber-500"
                      }`}
                    >
                      {ex.status === "published" ? "Xuất bản" : "Nháp"}
                    </span>
                  </div>
                  <div className="pt-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-azota-muted">
                      {new Date(ex.updated_at).toLocaleDateString("vi-VN")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/exams/${ex.id}/edit`}
                        className="h-8 px-2.5 rounded-lg bg-azota-pill border border-azota-border text-[11px] font-semibold text-azota-text inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Sửa
                      </Link>
                      <Link
                        href={`/exams/${ex.id}/settings`}
                        className="h-8 w-8 rounded-lg bg-azota-pill border border-azota-border text-azota-text inline-flex items-center justify-center"
                        title="Cấu hình"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => copyShare(ex)}
                        className="h-8 w-8 rounded-lg bg-azota-pill border border-azota-border text-azota-text inline-flex items-center justify-center"
                        title="Copy link"
                      >
                        {copiedId === ex.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ex)}
                        className="h-8 w-8 rounded-lg border border-azota-border text-azota-muted hover:text-rose-500 inline-flex items-center justify-center"
                        title="Xóa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop List Table (>= md) */}
            <div className="hidden md:block rounded-2xl bg-azota-card border border-azota-border overflow-x-auto shadow-card">
            <table className="w-full text-sm min-w-[780px]">
              <thead className="border-b border-azota-borderSubtle text-xs text-azota-muted">
                <tr>
                  <th className="w-10 px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      className="rounded accent-purple-500 cursor-pointer"
                      aria-label="Chọn tất cả"
                    />
                  </th>
                  <th className="text-left px-2 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("title")}
                      className="inline-flex items-center gap-1 hover:text-azota-text transition"
                    >
                      Tên
                      {sortKey === "title" && (sortDir === "asc" ? <ArrowUp className="w-3 h-3 text-purple-700 dark:text-purple-300" /> : <ArrowDown className="w-3 h-3 text-purple-700 dark:text-purple-300" />)}
                    </button>
                  </th>
                  <th className="text-center px-3 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("attempt_count")}
                      className="inline-flex items-center gap-1 hover:text-azota-text transition"
                    >
                      Số bài đã nộp
                      {sortKey === "attempt_count" && (sortDir === "asc" ? <ArrowUp className="w-3 h-3 text-purple-700 dark:text-purple-300" /> : <ArrowDown className="w-3 h-3 text-purple-700 dark:text-purple-300" />)}
                    </button>
                  </th>
                  <th className="text-center px-3 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-azota-text transition"
                    >
                      Trạng thái
                      {sortKey === "status" && (sortDir === "asc" ? <ArrowUp className="w-3 h-3 text-purple-700 dark:text-purple-300" /> : <ArrowDown className="w-3 h-3 text-purple-700 dark:text-purple-300" />)}
                    </button>
                  </th>
                  <th className="text-center px-3 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("total_questions")}
                      className="inline-flex items-center gap-1 hover:text-azota-text transition"
                    >
                      Số câu
                      {sortKey === "total_questions" && (sortDir === "asc" ? <ArrowUp className="w-3 h-3 text-purple-700 dark:text-purple-300" /> : <ArrowDown className="w-3 h-3 text-purple-700 dark:text-purple-300" />)}
                    </button>
                  </th>
                  <th className="text-left px-3 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("updated_at")}
                      className="inline-flex items-center gap-1 hover:text-azota-text transition"
                    >
                      Thời gian tạo
                      {sortKey === "updated_at" && (sortDir === "asc" ? <ArrowUp className="w-3 h-3 text-purple-700 dark:text-purple-300" /> : <ArrowDown className="w-3 h-3 text-purple-700 dark:text-purple-300" />)}
                    </button>
                  </th>
                  <th className="text-right px-4 py-3 font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-azota-borderSubtle">
                {filtered.map((ex) => (
                  <tr
                    key={ex.id}
                    className={`hover:bg-azota-cardHover/60 transition ${
                      selectedIds.has(ex.id) ? "bg-azota-purple/10" : ""
                    }`}
                  >
                    <td className="px-4 py-3.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(ex.id)}
                        onChange={() => toggleSelect(ex.id)}
                        className="rounded accent-purple-500 cursor-pointer"
                        aria-label={`Chọn ${ex.title}`}
                      />
                    </td>
                    <td className="px-2 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-purple-400 shrink-0" />
                        <Link
                          href={`/exams/${ex.id}/edit`}
                          className="font-medium text-azota-text hover:text-purple-200 truncate max-w-xs"
                        >
                          {ex.title}
                        </Link>
                        <span className="px-1.5 py-0.5 rounded bg-azota-pill text-[11px] font-mono text-blue-700 dark:text-blue-300 shrink-0">
                          {ex.code}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <Link
                        href={`/exams/${ex.id}/attempts`}
                        className="inline-flex items-center gap-1 text-azota-text hover:text-azota-text"
                      >
                        <Users className="w-3.5 h-3.5 text-azota-muted" />
                        {ex.attempt_count}
                      </Link>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          ex.status === "published"
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {ex.status === "published" ? "Đã xuất bản" : "Nháp"}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-center text-azota-muted">{ex.total_questions}</td>
                    <td className="px-3 py-3.5 text-xs text-azota-muted">
                      {new Date(ex.updated_at).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/exams/${ex.id}/edit`}
                          className="p-1.5 rounded-lg bg-azota-pill hover:bg-azota-purple/30 text-azota-text"
                          title="Sửa đề DSL"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          href={`/exams/${ex.id}/settings`}
                          className="p-1.5 rounded-lg bg-azota-pill hover:bg-azota-purple/30 text-azota-text"
                          title="Cấu hình"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          onClick={() => copyShare(ex)}
                          className="p-1.5 rounded-lg bg-azota-pill hover:bg-azota-purple/30 text-azota-text"
                          title="Copy link chia sẻ"
                        >
                          {copiedId === ex.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => setQrExam(ex)}
                          className="p-1.5 rounded-lg bg-azota-pill hover:bg-azota-purple/30 text-blue-700 dark:text-blue-300"
                          title="QR Code"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                        <Link
                          href={`/exam/${ex.code}`}
                          className="p-1.5 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-white"
                          title="Mở đề"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          onClick={() => handleDelete(ex)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/20 text-azota-muted hover:text-rose-300"
                          title="Xóa"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <div className="relative">
                          <button
                            onClick={() => setMenuExamId((cur) => (cur === ex.id ? null : ex.id))}
                            className="p-1.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover text-azota-text"
                            title="Thêm thao tác"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                          {menuExamId === ex.id && (
                            <>
                              <div role="presentation"
                                className="fixed inset-0 z-30"
                                onClick={() => setMenuExamId(null)}
                              />
                              <div className="absolute right-0 mt-1.5 z-40 w-48 rounded-xl bg-azota-card border border-azota-border shadow-2xl py-1.5 text-xs">
                                <Link
                                  href={`/exam/${ex.code}`}
                                  onClick={() => setMenuExamId(null)}
                                  className="flex items-center gap-2 px-3 py-2 text-azota-text hover:bg-azota-cardHover"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 text-azota-muted" /> Xem nội dung đề
                                </Link>
                                <Link
                                  href={`/exams/${ex.id}/attempts`}
                                  onClick={() => setMenuExamId(null)}
                                  className="flex items-center gap-2 px-3 py-2 text-azota-text hover:bg-azota-cardHover"
                                >
                                  <Users className="w-3.5 h-3.5 text-azota-muted" /> Danh sách đã làm
                                </Link>
                                <button
                                  onClick={() => {
                                    copyShare(ex);
                                    setMenuExamId(null);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-azota-text hover:bg-azota-cardHover"
                                >
                                  <Copy className="w-3.5 h-3.5 text-azota-muted" /> Sao chép link
                                </button>
                                <button
                                  onClick={() => {
                                    setQrExam(ex);
                                    setMenuExamId(null);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-azota-text hover:bg-azota-cardHover"
                                >
                                  <QrCode className="w-3.5 h-3.5 text-azota-muted" /> Mã QR chia sẻ
                                </button>
                                <button
                                  onClick={() => openMoveModal(ex)}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-azota-text hover:bg-azota-cardHover"
                                >
                                  <Folder className="w-3.5 h-3.5 text-purple-700 dark:text-purple-300" /> Chuyển vào thư mục
                                </button>
                                <button
                                  onClick={() => void handleDuplicate(ex)}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-azota-text hover:bg-azota-cardHover"
                                >
                                  <CopyPlus className="w-3.5 h-3.5 text-emerald-400" /> Nhân bản đề
                                </button>
                                <div className="my-1 border-t border-azota-borderSubtle" />
                                <Link
                                  href={`/exams/${ex.id}/settings`}
                                  onClick={() => setMenuExamId(null)}
                                  className="flex items-center gap-2 px-3 py-2 text-azota-text hover:bg-azota-cardHover"
                                >
                                  <Settings2 className="w-3.5 h-3.5 text-azota-muted" /> Cài đặt
                                </Link>
                                <Link
                                  href={`/exams/${ex.id}/edit`}
                                  onClick={() => setMenuExamId(null)}
                                  className="flex items-center gap-2 px-3 py-2 text-azota-text hover:bg-azota-cardHover"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-azota-muted" /> Chỉnh sửa
                                </Link>
                                <div className="my-1 border-t border-azota-borderSubtle" />
                                <button
                                  onClick={() => {
                                    setMenuExamId(null);
                                    handleDelete(ex);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-rose-700 dark:text-rose-300 hover:bg-rose-500/15"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Xóa đề
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((ex) => (
              <div
                key={ex.id}
                className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/exams/${ex.id}/edit`} className="font-semibold text-azota-text line-clamp-2 hover:text-purple-200">
                    {ex.title}
                  </Link>
                  <span className="px-2 py-0.5 rounded bg-azota-pill text-blue-700 dark:text-blue-300 text-xs font-mono shrink-0">
                    {ex.code}
                  </span>
                </div>
                <div className="text-xs text-azota-muted flex flex-wrap gap-x-3 gap-y-1">
                  <span>{ex.total_questions} câu</span>
                  <span>{ex.duration_min} phút</span>
                  <span>{ex.attempt_count} bài nộp</span>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-azota-borderSubtle">
                  <Link
                    href={`/exams/${ex.id}/edit`}
                    className="flex-1 h-8 rounded-lg bg-azota-pill hover:bg-azota-cardHover text-xs font-medium text-azota-text inline-flex items-center justify-center"
                  >
                    Sửa đề
                  </Link>
                  <button
                    type="button"
                    title="Nhân bản đề"
                    onClick={() => void handleDuplicate(ex)}
                    className="h-8 w-8 rounded-lg bg-azota-pill hover:bg-azota-cardHover text-azota-muted hover:text-emerald-400 inline-flex items-center justify-center shrink-0"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                  </button>
                  <Link
                    href={`/exam/${ex.code}`}
                    className="flex-1 h-8 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center justify-center"
                  >
                    Mở đề
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Move exam to folder modal */}
      {moveExam && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setMoveExam(null)}
        >
          <form
            onSubmit={handleMoveExam}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-bold text-azota-text">Chuyển vào thư mục</h3>
              <p className="text-xs text-azota-muted mt-1 line-clamp-1">{moveExam.title}</p>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => setMoveTargetFolderId("")}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-medium transition ${
                  moveTargetFolderId === ""
                    ? "bg-azota-purple/20 border-azota-purple text-purple-700 dark:text-purple-200"
                    : "bg-azota-canvas border-azota-border text-azota-muted hover:border-slate-500"
                }`}
              >
                <Folder className="w-4 h-4" /> Ngoài thư mục (Tất cả)
              </button>
              {folders.map((f) => (
                <button
                  key={`mv-${f.id}`}
                  type="button"
                  onClick={() => setMoveTargetFolderId(f.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium transition ${
                    moveTargetFolderId === f.id
                      ? "bg-azota-purple/20 border-azota-purple text-purple-700 dark:text-purple-200"
                      : "bg-azota-canvas border-azota-border text-azota-muted hover:border-slate-500"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <Folder className="w-4 h-4 text-purple-400 shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </span>
                  <span className="text-[10px] text-azota-muted">{f.exam_count}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMoveExam(null)}
                className="h-9 px-4 rounded-xl bg-azota-pill text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={moving}
                className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white disabled:opacity-60"
              >
                {moving ? "Đang lưu..." : "Lưu"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New folder modal */}
      {showNewFolder && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowNewFolder(false)}
        >
          <form
            onSubmit={createFolder}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-azota-text">Tạo thư mục mới</h3>
            <input
              autoFocus
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="VD: Ôn tập CK1 - Lớp 12"
              className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewFolder(false)}
                className="h-9 px-4 rounded-lg bg-azota-pill text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white"
              >
                Tạo
              </button>
            </div>
          </form>
        </div>
      )}

      {qrExam && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setQrExam(null)}
        >
          <div
            className="bg-azota-card border border-azota-border rounded-2xl p-6 max-w-xs w-full text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold text-azota-text text-sm line-clamp-2">{qrExam.title}</h3>
            <div className="bg-white rounded-xl p-3 inline-block">
              <img src={`/api/exams/${qrExam.code}/qr`} alt="QR" className="w-44 h-44" />
            </div>
            <div className="text-xs text-azota-muted font-mono">
              Mã đề: <span className="text-azota-text font-semibold">{qrExam.code}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(qrExam.code);
                  toast.success(`Đã sao chép mã đề ${qrExam.code}`);
                }}
                className="h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" /> Chép mã
              </button>
              <a
                href={`/api/exams/${qrExam.code}/qr`}
                download={`qr-${qrExam.code}.png`}
                className="h-9 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                style={{ color: "#ffffff" }}
              >
                <Download className="w-3.5 h-3.5" /> Tải QR PNG
              </a>
            </div>
            <button
              onClick={() => setQrExam(null)}
              className="w-full h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover text-xs font-medium text-azota-text"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
