"use client";

import {
  BarChart3,
  Check,
  Copy,
  Download,
  Edit3,
  Plus,
  QrCode,
  RefreshCw,
  School,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ClassGradebookModal } from "@/components/classes/ClassGradebookModal";
import { AppShell } from "@/components/layout/AppShell";

interface ClassroomItem {
  id: string;
  name: string;
  grade: string;
  school_year: string;
  join_code?: string | null;
  student_count: number;
  linked_count?: number;
  created_at: string;
}

interface StudentItem {
  id: string;
  classroom_id: string;
  full_name: string;
  student_code: string;
  user_id?: string | null;
  linked_email?: string | null;
  created_at: string;
}

export default function ClassesPage() {
  const [classes, setClasses] = useState<ClassroomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  // Create / edit class modal
  const [showForm, setShowForm] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassroomItem | null>(null);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const [schoolYear, setSchoolYear] = useState("2026 - 2027");
  const [saving, setSaving] = useState(false);

  // Student roster modal
  const [rosterClass, setRosterClass] = useState<ClassroomItem | null>(null);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [bulkNames, setBulkNames] = useState("");
  const [addingStudents, setAddingStudents] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrClass, setQrClass] = useState<ClassroomItem | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [gradebookClass, setGradebookClass] = useState<ClassroomItem | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const openClassQr = async (c: ClassroomItem) => {
    if (!c.join_code) return;
    setQrClass(c);
    setQrDataUrl("");
    try {
      const url = `${window.location.origin}/classes?join=${encodeURIComponent(c.join_code)}`;
      const dataUrl = await QRCode.toDataURL(url, { width: 320, margin: 2 });
      setQrDataUrl(dataUrl);
    } catch {
      toast.error("Không tạo được mã QR lớp.");
    }
  };

  const handleImportCsv = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "").replace(/^\uFEFF/, "");
      const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const parsedNames: string[] = [];
      for (const line of lines) {
        const parts = line.split(/[,;\t]/).map((p) => p.replace(/^"|"$/g, "").trim());
        const first = (parts[0] || "").toLowerCase();
        if (first === "stt" || first === "họ tên" || first === "ho ten" || first === "full_name") {
          continue;
        }
        const nameCol = /^\d+$/.test(parts[0] || "") && parts[1] ? parts[1] : parts[0];
        if (nameCol) parsedNames.push(nameCol);
      }
      if (parsedNames.length === 0) {
        toast.error("Không tìm thấy tên học sinh hợp lệ trong file.");
        return;
      }
      setBulkNames((prev) =>
        prev.trim() ? `${prev.trim()}\n${parsedNames.join("\n")}` : parsedNames.join("\n")
      );
      toast.success(`Đã đọc ${parsedNames.length} học sinh từ ${file.name}.`);
    };
    reader.readAsText(file, "utf-8");
  };

  const exportRosterCsv = () => {
    if (!rosterClass || students.length === 0) return;
    const rows = [
      ["STT", "HoTen", "MaHocSinh", "EmailLienKet"].join(","),
      ...students.map((s, idx) =>
        [
          idx + 1,
          `"${(s.full_name || "").replace(/"/g, '""')}"`,
          `"${(s.student_code || "").replace(/"/g, '""')}"`,
          `"${(s.linked_email || "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lop-${rosterClass.name.replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyJoinCode = (c: ClassroomItem) => {
    if (!c.join_code) return;
    navigator.clipboard.writeText(c.join_code);
    setCopiedId(c.id);
    toast.success(`Đã sao chép mã lớp ${c.join_code}`);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const regenerateCode = async (c: ClassroomItem) => {
    const res = await fetch("/api/classes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, regenerate_code: true }),
    });
    const data = await res.json();
    if (res.ok && data.join_code) {
      toast.success(`Đã đổi mã lớp mới: ${data.join_code}`);
      setClasses((prev) =>
        prev.map((x) => (x.id === c.id ? { ...x, join_code: data.join_code } : x))
      );
    } else {
      toast.error(data.error || "Không đổi được mã lớp.");
    }
  };

  const loadClasses = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/classes");
      const data = await res.json();
      setClasses(data.classes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClasses();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) => c.name.toLowerCase().includes(q) || c.grade.toLowerCase().includes(q)
    );
  }, [classes, query]);

  const openCreate = () => {
    setEditingClass(null);
    setName("");
    setGrade("");
    setSchoolYear("2026 - 2027");
    setError("");
    setShowForm(true);
  };

  const openEdit = (c: ClassroomItem) => {
    setEditingClass(c);
    setName(c.name);
    setGrade(c.grade || "");
    setSchoolYear(c.school_year || "2026 - 2027");
    setError("");
    setShowForm(true);
  };

  const submitClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/classes", {
        method: editingClass ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingClass
            ? { id: editingClass.id, name: name.trim(), grade: grade.trim(), school_year: schoolYear.trim() }
            : { name: name.trim(), grade: grade.trim(), school_year: schoolYear.trim() }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể lưu lớp học.");
        if (res.status === 401) {
          window.dispatchEvent(new Event("epiozota:open-auth"));
        }
        return;
      }
      setShowForm(false);
      loadClasses();
    } finally {
      setSaving(false);
    }
  };

  const deleteClass = async (c: ClassroomItem) => {
    if (!confirm(`Xóa lớp "${c.name}" và toàn bộ danh sách học sinh trong lớp?`)) return;
    const res = await fetch(`/api/classes?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    if (res.ok) loadClasses();
  };

  const openRoster = async (c: ClassroomItem) => {
    setRosterClass(c);
    setBulkNames("");
    setLoadingStudents(true);
    try {
      const res = await fetch(`/api/classes/${c.id}/students`);
      const data = await res.json();
      setStudents(data.students || []);
    } finally {
      setLoadingStudents(false);
    }
  };

  const addStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rosterClass || !bulkNames.trim()) return;
    setAddingStudents(true);
    try {
      const res = await fetch(`/api/classes/${rosterClass.id}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ names: bulkNames }),
      });
      if (res.ok) {
        setBulkNames("");
        const sr = await fetch(`/api/classes/${rosterClass.id}/students`).then((r) => r.json());
        setStudents(sr.students || []);
        loadClasses();
      }
    } finally {
      setAddingStudents(false);
    }
  };

  const removeStudent = async (st: StudentItem) => {
    if (!rosterClass) return;
    const res = await fetch(
      `/api/classes/${rosterClass.id}/students?studentId=${encodeURIComponent(st.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setStudents((prev) => prev.filter((x) => x.id !== st.id));
      loadClasses();
    }
  };

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Top bar mirroring Azota manage-classroom/0 */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-azota-text">Danh sách lớp</h1>
            <p className="text-xs text-azota-muted mt-0.5">{classes.length} lớp</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm lớp học..."
                className="w-full h-9 rounded-xl bg-azota-card border border-azota-border pl-9 pr-3 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
              />
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5 shadow-glowPurple"
              style={{ color: "#ffffff" }}
            >
              <Plus className="w-4 h-4" /> Tạo lớp học
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-sm text-azota-muted text-center py-12">Đang tải danh sách lớp...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl bg-azota-card border border-azota-border p-16 text-center space-y-4 shadow-card">
            <div className="w-16 h-16 rounded-full bg-purple-500/15 border border-dashed border-purple-400/40 text-purple-700 dark:text-purple-300 flex items-center justify-center mx-auto">
              <School className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <div className="text-base font-semibold text-azota-text">
                {classes.length === 0 ? "Chưa có lớp học nào" : "Không tìm thấy lớp học khớp từ khóa"}
              </div>
              <p className="text-xs text-azota-muted">
                Tạo lớp để thêm học sinh và quản lý sĩ số trực tiếp ngay trên máy local.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white inline-flex items-center gap-1.5 shadow-glowPurple"
            >
              <Plus className="w-4 h-4" /> Tạo lớp học
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4 shadow-card hover:border-azota-purple/50 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-azota-text truncate">{c.name}</h3>
                    <div className="text-xs text-azota-muted mt-0.5 flex flex-wrap gap-2">
                      {c.grade && <span>Khối {c.grade}</span>}
                      {c.school_year && <span>{c.school_year}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="p-1.5 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-cardHover"
                      title="Sửa lớp"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteClass(c)}
                      className="p-1.5 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/15"
                      title="Xóa lớp"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {c.join_code && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2">
                    <div className="text-[11px] text-azota-muted">
                      Mã vào lớp:{" "}
                      <span className="font-mono font-bold text-azota-purple tracking-wider">
                        {c.join_code}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => copyJoinCode(c)}
                        title="Sao chép mã lớp"
                        className="p-1 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill"
                      >
                        {copiedId === c.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void openClassQr(c)}
                        title="Hiện QR mã lớp cỡ lớn"
                        className="p-1 rounded-lg text-azota-muted hover:text-azota-purple hover:bg-azota-pill"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void regenerateCode(c)}
                        title="Đổi mã lớp mới"
                        className="p-1 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-azota-borderSubtle flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1.5 text-xs text-azota-text">
                      <Users className="w-3.5 h-3.5 text-azota-purple" />
                      {c.student_count} học sinh
                    </span>
                    <div className="text-[11px] text-azota-muted">
                      Đã liên kết: {c.linked_count ?? 0}/{c.student_count}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGradebookClass(c)}
                      className="h-9 px-3 rounded-xl bg-azota-surfaceSubtle hover:bg-azota-pill border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-azota-purple" /> Bảng điểm
                    </button>
                    <button
                      type="button"
                      onClick={() => openRoster(c)}
                      className="h-9 px-3 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-medium text-azota-purple inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Học sinh
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / edit class modal */}
      {showForm && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70  p-4"
          onClick={() => setShowForm(false)}
        >
          <form
            onSubmit={submitClass}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">
                {editingClass ? "Sửa lớp học" : "Tạo lớp học mới"}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="text-azota-muted hover:text-azota-text">
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                {error}
              </div>
            )}
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-azota-muted mb-1">Tên lớp *</label>
                <input
                  autoFocus
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: 12A1"
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-purple"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-azota-muted mb-1">Khối</label>
                  <input
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    placeholder="VD: 12"
                    className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                  />
                </div>
                <div>
                  <label className="block text-azota-muted mb-1">Năm học</label>
                  <input
                    value={schoolYear}
                    onChange={(e) => setSchoolYear(e.target.value)}
                    placeholder="2026 - 2027"
                    className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="h-9 px-4 rounded-xl bg-azota-pill text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white disabled:opacity-60"
              >
                {saving ? "Đang lưu..." : editingClass ? "Cập nhật" : "Tạo lớp"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Student roster modal */}
      {rosterClass && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70  p-4"
          onClick={() => setRosterClass(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl bg-azota-card border border-azota-border shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-azota-borderSubtle flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-azota-text">Học sinh lớp {rosterClass.name}</h3>
                <p className="text-xs text-azota-muted">{students.length} học sinh</p>
              </div>
              <button
                type="button"
                onClick={() => setRosterClass(null)}
                className="p-1.5 rounded-xl text-azota-muted hover:text-azota-text"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <form onSubmit={addStudents} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-azota-muted">
                    Thêm học sinh nhanh (mỗi dòng 1 họ tên)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={csvInputRef}
                      type="file"
                      accept=".csv,.txt"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImportCsv(f);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => csvInputRef.current?.click()}
                      className="h-7 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-[11px] font-medium text-azota-text inline-flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3" /> Nhập CSV/TXT
                    </button>
                    {students.length > 0 && (
                      <button
                        type="button"
                        onClick={exportRosterCsv}
                        className="h-7 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-[11px] font-medium text-azota-text inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> Xuất CSV
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={bulkNames}
                  onChange={(e) => setBulkNames(e.target.value)}
                  placeholder={"Nguyễn Văn An\nTrần Thị Bình\nLê Minh Cường"}
                  className="w-full rounded-xl bg-azota-canvas border border-azota-border px-3 py-2 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingStudents || !bulkNames.trim()}
                    className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {addingStudents ? "Đang thêm..." : "Thêm học sinh"}
                  </button>
                </div>
              </form>

              {loadingStudents ? (
                <div className="text-xs text-azota-muted text-center py-6">Đang tải danh sách...</div>
              ) : students.length === 0 ? (
                <div className="rounded-2xl bg-azota-canvas border border-azota-borderSubtle p-6 text-center text-xs text-azota-muted">
                  Chưa có học sinh nào trong lớp này.
                </div>
              ) : (
                <div className="rounded-2xl bg-azota-canvas border border-azota-borderSubtle divide-y divide-azota-borderSubtle">
                  {students.map((st, idx) => (
                    <div key={st.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 text-azota-muted font-mono shrink-0">{idx + 1}</span>
                        <div className="min-w-0">
                          <div className="text-azota-text font-medium truncate">{st.full_name}</div>
                          {st.user_id ? (
                            <span className="inline-block text-[10px] text-emerald-400">
                              Đã liên kết{st.linked_email ? ` (${st.linked_email})` : ""}
                            </span>
                          ) : (
                            <span className="inline-block text-[10px] text-azota-muted">
                              Chưa liên kết tài khoản
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeStudent(st)}
                        className="p-1 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/15 shrink-0"
                        title="Xóa khỏi lớp"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {qrClass && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75  p-4"
          onClick={() => setQrClass(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-azota-card border border-azota-border p-7 text-center space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-lg font-bold text-azota-text">Lớp {qrClass.name}</h3>
              <p className="text-xs text-azota-muted mt-0.5">
                Học sinh quét mã QR hoặc nhập mã bên dưới để tham gia lớp
              </p>
            </div>
            <div className="bg-white rounded-2xl p-4 inline-block shadow">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`QR ${qrClass.join_code}`} className="w-60 h-60" />
              ) : (
                <div className="w-60 h-60 flex items-center justify-center text-xs text-slate-500">
                  Đang tạo QR...
                </div>
              )}
            </div>
            <div className="text-3xl font-mono font-extrabold tracking-[0.2em] text-azota-purple">
              {qrClass.join_code}
            </div>
            <button
              type="button"
              onClick={() => setQrClass(null)}
              className="w-full h-10 rounded-xl bg-azota-pill hover:bg-azota-cardHover text-xs font-semibold text-azota-text"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
      <ClassGradebookModal
        classroomId={gradebookClass?.id || null}
        classroomName={gradebookClass?.name || ""}
        onClose={() => setGradebookClass(null)}
      />
    </AppShell>
  );
}
