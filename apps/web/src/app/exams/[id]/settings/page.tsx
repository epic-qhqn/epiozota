"use client";

import { Columns2, Focus, Keyboard, LayoutList, Loader2, Sigma, Type } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DEFAULT_EXAM_CONFIG, type ExamDTO, type ExamLayoutMode, type ExamOnlineConfig } from "@/lib/types";

const TOC = [
  { id: "sec-mode", label: "Loại cấu hình" },
  { id: "sec-general", label: "Cấu hình chung" },
  { id: "sec-security", label: "Bảo mật" },
  { id: "sec-shuffle", label: "Đảo câu hỏi và đáp án" },
  { id: "sec-keyboard", label: "Bàn phím nhập liệu" },
  { id: "sec-room", label: "Giao diện phòng thi" },
  { id: "sec-audio", label: "Bài nghe (Audio)" },
  { id: "sec-scale", label: "Thang điểm" },
  { id: "sec-result", label: "Điểm và đáp án" },
  { id: "sec-other", label: "Khác" },
];

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`w-11 h-6 rounded-full transition relative shrink-0 ${
        checked ? "bg-azota-blue" : "bg-slate-600"
      }`}
    >
      <span
        className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition ${
          checked ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

export default function ExamSettingsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("Tổng hợp");
  const [durationMin, setDurationMin] = useState(40);
  const [accessMode, setAccessMode] = useState<ExamDTO["access_mode"]>("link");
  const [classroomIds, setClassroomIds] = useState<string[]>([]);
  const [availableClasses, setAvailableClasses] = useState<
    { id: string; name: string; grade: string }[]
  >([]);
  const [cfg, setCfg] = useState<ExamOnlineConfig>(DEFAULT_EXAM_CONFIG);
  const [passwordInput, setPasswordInput] = useState("");
  const [clearPassword, setClearPassword] = useState(false);
  const [activeSec, setActiveSec] = useState("sec-mode");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/exams/${params.id}?edit=1`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tải được đề.");
        const e: ExamDTO = d.exam;
        setExam(e);
        setTitle(e.title);
        setSubject(e.subject);
        setDurationMin(e.duration_min);
        setAccessMode(e.access_mode);
        setClassroomIds(Array.isArray(e.classroom_ids) ? e.classroom_ids : []);
        setCfg({
          ...DEFAULT_EXAM_CONFIG,
          ...(e.config || {}),
          tf_scale_percent: {
            ...DEFAULT_EXAM_CONFIG.tf_scale_percent,
            ...(e.config?.tf_scale_percent || {}),
          },
        });
      })
      .catch((e) => setError(e.message));
    fetch("/api/classes")
      .then((r) => r.json())
      .then((d) => setAvailableClasses(d.classes || []))
      .catch(() => {});
  }, [params.id]);

  const save = async (publish: boolean) => {
    if (!exam) return;
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const payload: Record<string, unknown> = {
        title,
        subject,
        duration_min: durationMin,
        access_mode: accessMode,
        classroom_ids: classroomIds,
        status: publish ? "published" : exam.status,
        config: cfg,
      };
      if (clearPassword) payload.password = "";
      else if (passwordInput.trim()) payload.password = passwordInput.trim();

      const res = await fetch(`/api/exams/${exam.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Lưu thất bại.");
        return;
      }
      setExam(data.exam);
      setPasswordInput("");
      setClearPassword(false);
      if (publish) {
        router.push(`/exams/${exam.id}/published`);
      } else {
        setMsg("Đã lưu nháp cấu hình.");
        setTimeout(() => setMsg(""), 2500);
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleKeyboard = (k: "basic" | "math_fx" | "rich_text") => {
    setCfg((prev) => {
      const set = new Set(prev.input_keyboards);
      if (set.has(k) && set.size > 1) set.delete(k);
      else set.add(k);
      return { ...prev, input_keyboards: Array.from(set) };
    });
  };

  const toLocalInput = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const off = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - off).toISOString().slice(0, 16);
  };

  if (!exam && !error) {
    return (
      <AppShell backHref={`/exams/${params.id}/actions`} backLabel="Quay lại">
        <div className="p-12 text-center text-sm text-azota-muted">Đang tải cấu hình...</div>
      </AppShell>
    );
  }

  return (
    <AppShell backHref={`/exams/${params.id}/actions`} backLabel="Quay lại">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-azota-text">Cấu hình đề thi Online</h1>
          {exam && (
            <p className="text-xs text-azota-muted mt-1">
              Tên đề thi: <span className="text-azota-text">{exam.title}</span> - Mã đề:{" "}
              <span className="font-mono text-blue-700 dark:text-blue-300">{exam.code}</span>
            </p>
          )}
        </div>

        {(msg || error) && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs border ${
              error
                ? "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-200"
                : "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-200"
            }`}
          >
            {error || msg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] gap-6 items-start">
          {/* Left column: 8 configuration cards mirroring Azota screenshots 5-9 */}
          <div className="space-y-5">
            {/* 1. Loại cấu hình */}
            <section id="sec-mode" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-sm font-semibold text-azota-text">Loại cấu hình</h2>
                <div className="inline-flex rounded-xl bg-azota-canvas border border-azota-border p-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCfg((p) => ({
                        ...p,
                        mode: "exam",
                        show_answer_policy: "after_close",
                      }))
                    }
                    className={`px-5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      cfg.mode === "exam" ? "bg-azota-blue text-white" : "text-azota-muted hover:text-white"
                    }`}
                  >
                    Kiểm tra
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCfg((p) => ({
                        ...p,
                        mode: "practice",
                        show_score_policy: "after_submit",
                        show_answer_policy: "after_submit",
                      }))
                    }
                    className={`px-5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      cfg.mode === "practice" ? "bg-azota-blue text-white" : "text-azota-muted hover:text-white"
                    }`}
                  >
                    Luyện tập
                  </button>
                </div>
              </div>
              <p className="text-xs text-azota-muted">
                {cfg.mode === "exam"
                  ? "Cấu hình này thường dùng cho các kỳ thi nghiêm túc, cần bảo mật đáp án và đề thi cho tới khi kết thúc."
                  : "Cấu hình luyện tập cho phép làm lại nhiều lần và xem điểm/đáp án ngay sau khi nộp bài."}
              </p>
            </section>

            {/* 2. Cấu hình chung */}
            <section id="sec-general" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
              <h2 className="text-sm font-semibold text-azota-text">Cấu hình chung</h2>

              <div>
                <label className="block text-xs text-azota-muted mb-1">Tên đề thi</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-azota-muted mb-1">Khối học</label>
                  <select
                    value={cfg.grade_level}
                    onChange={(e) => setCfg({ ...cfg, grade_level: e.target.value })}
                    className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                  >
                    {["Khối 6", "Khối 7", "Khối 8", "Khối 9", "Khối 10", "Khối 11", "Khối 12", "Đại học / Khác"].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-azota-muted mb-1">Môn học</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                  >
                    {["Tổng hợp", "Toán", "Vật lí", "Hóa học", "Sinh học", "Tiếng Anh", "Tin học", "Lịch sử", "Địa lí", "Ngữ văn", "GDCD / KTPL"].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-azota-muted mb-1">Mục đích tạo đề</label>
                <select
                  value={cfg.purpose}
                  onChange={(e) => setCfg({ ...cfg, purpose: e.target.value })}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                >
                  {["Ôn tập theo chương bài", "Kiểm tra thường xuyên", "Kiểm tra giữa kì", "Kiểm tra cuối kì", "Thi thử THPT"].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-azota-muted mb-1">Thời gian làm bài (phút)</label>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                />
                <p className="text-[11px] text-azota-muted mt-1">Nhập 0 để không giới hạn thời gian.</p>
              </div>

              <div>
                <label className="block text-xs text-azota-muted mb-1">Thời gian giao đề (bỏ trống nếu không giới hạn)</label>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3">
                  <input
                    type="datetime-local"
                    value={toLocalInput(cfg.open_at)}
                    onChange={(e) =>
                      setCfg({ ...cfg, open_at: e.target.value ? new Date(e.target.value).toISOString() : null })
                    }
                    className="h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                  />
                  <input
                    type="datetime-local"
                    value={toLocalInput(cfg.close_at)}
                    onChange={(e) =>
                      setCfg({ ...cfg, close_at: e.target.value ? new Date(e.target.value).toISOString() : null })
                    }
                    className="h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                  />
                  <button
                    type="button"
                    onClick={() => setCfg({ ...cfg, open_at: null, close_at: null })}
                    className="h-10 px-4 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text"
                  >
                    Đặt lại
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs text-azota-muted">Ai được phép làm</div>
                <div className="flex flex-wrap gap-4 text-sm">
                  {[
                    { val: "link", label: "Tất cả mọi người" },
                    { val: "auth", label: "Cần đăng nhập" },
                    { val: "private", label: "Chỉ mình tôi" },
                  ].map((opt) => (
                    <label key={opt.val} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="access_mode"
                        checked={accessMode === opt.val}
                        onChange={() => setAccessMode(opt.val as ExamDTO["access_mode"])}
                        className="accent-blue-500"
                      />
                      <span className="text-azota-text">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-azota-borderSubtle">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-azota-muted">Giao cho lớp (tùy chọn)</div>
                  <span className="text-[11px] text-azota-muted">
                    Đã chọn {classroomIds.length} lớp
                  </span>
                </div>
                {availableClasses.length === 0 ? (
                  <p className="text-[11px] text-azota-muted">
                    Chưa có lớp học nào. Tạo lớp tại mục Danh sách lớp để giao đề đích danh.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableClasses.map((c) => {
                        const checked = classroomIds.includes(c.id);
                        return (
                          <label
                            key={c.id}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer text-xs transition ${
                              checked
                                ? "border-azota-purple bg-azota-purple/10 text-azota-text"
                                : "border-azota-borderSubtle bg-azota-canvas text-azota-text"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setClassroomIds((prev) =>
                                  prev.includes(c.id)
                                    ? prev.filter((x) => x !== c.id)
                                    : [...prev, c.id]
                                )
                              }
                              className="accent-purple-600"
                            />
                            <span className="font-medium truncate">{c.name}</span>
                            {c.grade && (
                              <span className="text-[10px] text-azota-muted">({c.grade})</span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-azota-muted">
                      Khi chọn lớp và bật &quot;Cần đăng nhập&quot;, chỉ học sinh thuộc các lớp này mới mở và nộp được đề.
                    </p>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-azota-borderSubtle">
                <div>
                  <div className="text-sm font-medium text-azota-text">Thi tại phòng máy</div>
                  <div className="text-[11px] text-azota-muted">
                    Tự động đăng xuất sau khi nộp bài để người sau không bị nhầm tài khoản.
                  </div>
                </div>
                <Toggle checked={cfg.lab_mode} onChange={(v) => setCfg({ ...cfg, lab_mode: v })} />
              </div>
            </section>

            {/* 3. Bảo mật */}
            <section id="sec-security" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
              <h2 className="text-sm font-semibold text-azota-text">Bảo mật</h2>

              <div>
                <label className="block text-xs text-azota-muted mb-1">Số lượt làm</label>
                <input
                  type="number"
                  min={0}
                  value={cfg.max_attempts}
                  onChange={(e) => setCfg({ ...cfg, max_attempts: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                />
                <p className="text-[11px] text-azota-muted mt-1">*Nhập 0 để không giới hạn số lượt làm.</p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-azota-muted">
                    Mật khẩu đề thi {cfg.has_password && !clearPassword && <span className="text-emerald-400">(đang bật)</span>}
                  </label>
                  {cfg.has_password && (
                    <button
                      type="button"
                      onClick={() => setClearPassword((v) => !v)}
                      className="text-[11px] text-rose-700 dark:text-rose-300 hover:underline"
                    >
                      {clearPassword ? "Giữ mật khẩu cũ" : "Gỡ mật khẩu"}
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  value={passwordInput}
                  disabled={clearPassword}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={cfg.has_password ? "Để trống nếu giữ nguyên mật khẩu cũ..." : "Nhập mật khẩu ..."}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text disabled:opacity-40"
                />
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <div>
                  <div className="text-sm font-medium text-azota-text">Giám sát thoát màn hình</div>
                  <div className="text-[11px] text-azota-muted">
                    Ghi nhận vào nhật ký khi thí sinh chuyển tab, mất focus hoặc thoát toàn màn hình.
                  </div>
                </div>
                <Toggle
                  checked={cfg.anti_cheat_tab_switch}
                  onChange={(v) => setCfg({ ...cfg, anti_cheat_tab_switch: v })}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-azota-text">Xác thực thông tin thí sinh</div>
                  <div className="text-[11px] text-azota-muted">
                    Yêu cầu nhập họ tên / lớp trước khi bắt đầu làm bài.
                  </div>
                </div>
                <Toggle
                  checked={cfg.require_student_info}
                  onChange={(v) => setCfg({ ...cfg, require_student_info: v })}
                />
              </div>
            </section>

            {/* 4. Đảo câu hỏi và đáp án */}
            <section id="sec-shuffle" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
              <h2 className="text-sm font-semibold text-azota-text">Đảo câu hỏi và đáp án</h2>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-azota-text">Đảo thứ tự câu hỏi</div>
                  <div className="text-[11px] text-azota-muted">Tự động đảo câu hỏi trong phạm vi từng nhóm.</div>
                </div>
                <Toggle
                  checked={cfg.shuffle_questions}
                  onChange={(v) => setCfg({ ...cfg, shuffle_questions: v })}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-azota-text">Đảo thứ tự đáp án (A, B, C, D)</div>
                  <div className="text-[11px] text-azota-muted">Chấm điểm vẫn khớp chính xác theo nội dung gốc.</div>
                </div>
                <Toggle
                  checked={cfg.shuffle_options}
                  onChange={(v) => setCfg({ ...cfg, shuffle_options: v })}
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-sm font-medium text-azota-text">Đảo vị trí nhóm</div>
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="shuffle_groups"
                      checked={cfg.shuffle_groups_mode === "none"}
                      onChange={() => setCfg({ ...cfg, shuffle_groups_mode: "none" })}
                      className="accent-blue-500"
                    />
                    Không đảo
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="shuffle_groups"
                      checked={cfg.shuffle_groups_mode === "all"}
                      onChange={() => setCfg({ ...cfg, shuffle_groups_mode: "all" })}
                      className="accent-blue-500"
                    />
                    Đảo tất cả các nhóm
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-azota-text">Ẩn tiêu đề nhóm</div>
                  <div className="text-[11px] text-azota-muted">Ẩn tên các phần/nhóm khi thí sinh vào thi.</div>
                </div>
                <Toggle
                  checked={cfg.hide_group_titles}
                  onChange={(v) => setCfg({ ...cfg, hide_group_titles: v })}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-azota-text">Các phần bắt đầu từ câu 1</div>
                  <div className="text-[11px] text-azota-muted">Đánh số lại từ Câu 1 ở đầu mỗi nhóm.</div>
                </div>
                <Toggle
                  checked={cfg.reset_numbering_per_group}
                  onChange={(v) => setCfg({ ...cfg, reset_numbering_per_group: v })}
                />
              </div>
            </section>

            {/* 5. Bàn phím nhập liệu */}
            <section id="sec-keyboard" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3">
              <h2 className="text-sm font-semibold text-azota-text">Cấu hình bàn phím nhập liệu</h2>
              <p className="text-xs text-azota-muted">
                Chọn loại bàn phím hiển thị cho câu trả lời ngắn và tự luận (chọn được nhiều cái).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: "basic" as const, icon: Keyboard, title: "Bàn phím cơ bản", desc: "Văn bản thông thường" },
                  { id: "math_fx" as const, icon: Sigma, title: "Bàn phím toán học", desc: "Ký hiệu π, √, ≤, ≥, ^..." },
                  { id: "rich_text" as const, icon: Type, title: "Soạn thảo văn bản", desc: "Định dạng phong phú (tự luận)" },
                ].map((kb) => {
                  const Icon = kb.icon;
                  const active = cfg.input_keyboards.includes(kb.id);
                  return (
                    <button
                      key={kb.id}
                      type="button"
                      onClick={() => toggleKeyboard(kb.id)}
                      className={`p-4 rounded-xl border text-left space-y-1.5 transition ${
                        active
                          ? "bg-azota-blue/15 border-azota-blue text-azota-text"
                          : "bg-azota-canvas border-azota-borderSubtle text-azota-muted hover:border-azota-border"
                      }`}
                    >
                      <Icon className="w-5 h-5 text-blue-700 dark:text-blue-300" />
                      <div className="text-sm font-semibold">{kb.title}</div>
                      <div className="text-[11px] text-azota-muted">{kb.desc}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 5b. Giao diện phòng thi & Công cụ thí sinh */}
            <section id="sec-room" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-azota-text">Giao diện phòng thi & Công cụ thí sinh</h2>
                <p className="text-xs text-azota-muted mt-1">
                  Chọn bố cục mặc định khi thí sinh mở bài thi và các công cụ hỗ trợ làm bài.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: "classic" as ExamLayoutMode,
                      icon: LayoutList,
                      title: "Cổ điển",
                      desc: "Danh sách câu hỏi cuộn dọc kèm bảng câu hỏi bên phải",
                    },
                    {
                      id: "ielts" as ExamLayoutMode,
                      icon: Columns2,
                      title: "IELTS Split-screen",
                      desc: "Đoạn văn / đề đọc bên trái, câu hỏi bên phải, kéo chỉnh độ rộng",
                    },
                    {
                      id: "focus" as ExamLayoutMode,
                      icon: Focus,
                      title: "Tập trung (Focus)",
                      desc: "Hiển thị từng câu một, giảm xao nhãng tối đa",
                    },
                  ] as const
                ).map((layout) => {
                  const Icon = layout.icon;
                  const active = (cfg.default_exam_layout || "classic") === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      onClick={() => setCfg({ ...cfg, default_exam_layout: layout.id })}
                      aria-pressed={active}
                      className={`p-4 rounded-xl border text-left space-y-1.5 transition ${
                        active
                          ? "bg-azota-blue/15 border-azota-blue text-azota-text"
                          : "bg-azota-canvas border-azota-borderSubtle text-azota-muted hover:border-azota-border"
                      }`}
                    >
                      <Icon className="w-5 h-5 text-blue-700 dark:text-blue-300" />
                      <div className="text-sm font-semibold text-azota-text">{layout.title}</div>
                      <div className="text-[11px] text-azota-muted">{layout.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3 pt-2 border-t border-azota-borderSubtle">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-azota-text">Cho phép thí sinh tự đổi giao diện phòng thi</div>
                    <div className="text-[11px] text-azota-muted">
                      Thí sinh có thể chuyển đổi qua lại giữa Cổ điển, IELTS và Tập trung trong lúc làm bài.
                    </div>
                  </div>
                  <Toggle
                    checked={cfg.allow_student_layout_switch}
                    onChange={(v) => setCfg({ ...cfg, allow_student_layout_switch: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-azota-text">Cho phép tô sáng (Highlight 4 màu) và ghi chú</div>
                    <div className="text-[11px] text-azota-muted">
                      Bôi đen đoạn văn hoặc đề bài để tô sáng 4 màu và gắn ghi chú nháp (tự lưu trên thiết bị).
                    </div>
                  </div>
                  <Toggle
                    checked={cfg.enable_highlighter}
                    onChange={(v) => setCfg({ ...cfg, enable_highlighter: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-azota-text">Cho phép gạch bỏ đáp án loại trừ</div>
                    <div className="text-[11px] text-azota-muted">
                      Hiển thị nút gạch bỏ cho cả câu trắc nghiệm và các ý Đúng / Sai.
                    </div>
                  </div>
                  <Toggle
                    checked={cfg.enable_strikethrough}
                    onChange={(v) => setCfg({ ...cfg, enable_strikethrough: v })}
                  />
                </div>
              </div>
            </section>

            {/* 5c. Bài nghe (Listening Audio) */}
            <section id="sec-audio" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-azota-text">Bài nghe (Audio Listening)</h2>
                <p className="text-xs text-azota-muted mt-1">
                  Quy chế mặc định cho các file âm thanh (MP3, WAV, M4A, OGG...) chèn trong đề thi.
                </p>
              </div>

              <div>
                <label htmlFor="audio-max-plays" className="block text-xs text-azota-muted mb-1">
                  Số lượt nghe tối đa mặc định
                </label>
                <input
                  id="audio-max-plays"
                  type="number"
                  min={0}
                  max={20}
                  value={cfg.audio_max_plays ?? 2}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      audio_max_plays: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full sm:w-48 h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                />
                <p className="text-[11px] text-azota-muted mt-1">
                  Nhập 0 để không giới hạn lượt nghe. Có thể ghi đè từng file bằng cú pháp [audio:$id$|max=2].
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-azota-borderSubtle">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-azota-text">Khóa thanh tua</div>
                    <div className="text-[11px] text-azota-muted">
                      Không cho phép thí sinh kéo tua tiến/lùi khi đang làm bài thi nghe.
                    </div>
                  </div>
                  <Toggle
                    checked={Boolean(cfg.audio_lock_seek)}
                    onChange={(v) => setCfg({ ...cfg, audio_lock_seek: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-azota-text">Khóa nút tạm dừng khi đang phát</div>
                    <div className="text-[11px] text-azota-muted">
                      Mô phỏng phòng thi nghe thật: phát liên tục cho tới hết lượt.
                    </div>
                  </div>
                  <Toggle
                    checked={Boolean(cfg.audio_lock_pause)}
                    onChange={(v) => setCfg({ ...cfg, audio_lock_pause: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-azota-text">Cho phép đổi tốc độ phát (0.75x - 1.5x)</div>
                    <div className="text-[11px] text-azota-muted">
                      Phù hợp cho đề luyện tập nghe tiếng Anh.
                    </div>
                  </div>
                  <Toggle
                    checked={cfg.audio_allow_speed !== false}
                    onChange={(v) => setCfg({ ...cfg, audio_allow_speed: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-azota-text">Hiển thị lời thoại (Transcript) sau khi nộp bài</div>
                    <div className="text-[11px] text-azota-muted">
                      Thí sinh chỉ xem được lời thoại khi đã nộp bài và được phép xem đáp án.
                    </div>
                  </div>
                  <Toggle
                    checked={cfg.audio_show_transcript_after_submit !== false}
                    onChange={(v) => setCfg({ ...cfg, audio_show_transcript_after_submit: v })}
                  />
                </div>
              </div>
            </section>

            {/* 6. Thang điểm Đúng/Sai */}
            <section id="sec-scale" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3">
              <h2 className="text-sm font-semibold text-azota-text">Cấu hình thang điểm câu hỏi Đúng / Sai</h2>
              <p className="text-xs text-azota-muted">
                Cấu hình % số điểm nhận được theo số ý trả lời đúng (mặc định theo chuẩn mới 10% - 25% - 50% - 100%).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {([1, 2, 3, 4] as const).map((k) => (
                  <div key={k} className="flex items-center gap-3">
                    <span className="w-32 text-xs text-azota-muted">Trả lời đúng {k} ý</span>
                    <div className="flex-1 flex items-center rounded-xl bg-azota-canvas border border-azota-border overflow-hidden">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={cfg.tf_scale_percent[k]}
                        onChange={(e) =>
                          setCfg({
                            ...cfg,
                            tf_scale_percent: {
                              ...cfg.tf_scale_percent,
                              [k]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            },
                          })
                        }
                        className="flex-1 h-9 bg-transparent px-3 text-sm text-azota-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-blue"
                      />
                      <span className="px-3 text-xs text-azota-muted">%</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 7. Điểm và đáp án khi làm xong */}
            <section id="sec-result" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
              <h2 className="text-sm font-semibold text-azota-text">Điểm và đáp án khi làm xong</h2>

              <div className="space-y-1.5">
                <div className="text-xs text-azota-muted font-medium">Cho xem điểm</div>
                <div className="flex flex-wrap gap-4 text-xs">
                  {[
                    { val: "never", label: "Không" },
                    { val: "after_submit", label: "Khi làm bài xong" },
                    { val: "after_close", label: "Khi tất cả thi xong" },
                  ].map((o) => (
                    <label key={o.val} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="show_score"
                        checked={cfg.show_score_policy === o.val}
                        onChange={() => setCfg({ ...cfg, show_score_policy: o.val as ExamOnlineConfig["show_score_policy"] })}
                        className="accent-blue-500"
                      />
                      {o.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs text-azota-muted font-medium">Cho xem đề thi và đáp án</div>
                <div className="flex flex-wrap gap-4 text-xs">
                  {[
                    { val: "never", label: "Không" },
                    { val: "after_submit", label: "Khi làm bài xong" },
                    { val: "after_close", label: "Khi tất cả thi xong" },
                    { val: "min_score", label: "Khi đạt điểm tối thiểu" },
                  ].map((o) => (
                    <label key={o.val} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="show_ans"
                        checked={cfg.show_answer_policy === o.val}
                        onChange={() => setCfg({ ...cfg, show_answer_policy: o.val as ExamOnlineConfig["show_answer_policy"] })}
                        className="accent-blue-500"
                      />
                      {o.label}
                    </label>
                  ))}
                </div>
                {cfg.show_answer_policy === "min_score" && (
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={cfg.min_score_to_show_answer}
                    onChange={(e) => setCfg({ ...cfg, min_score_to_show_answer: Number(e.target.value) || 0 })}
                    placeholder="Điểm tối thiểu"
                    className="w-40 h-9 rounded-lg bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                  />
                )}
              </div>

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-azota-borderSubtle">
                <div>
                  <div className="text-sm font-medium text-azota-text">Ẩn đáp án cho câu trả lời sai</div>
                  <div className="text-[11px] text-azota-muted">
                    Chỉ báo đúng/sai chứ không lộ đáp án đúng ở câu làm sai - giúp tự luyện hiệu quả hơn.
                  </div>
                </div>
                <Toggle
                  checked={cfg.hide_answer_for_wrong}
                  onChange={(v) => setCfg({ ...cfg, hide_answer_for_wrong: v })}
                />
              </div>
            </section>

            {/* 8. Khác */}
            <section id="sec-other" className="scroll-mt-20 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
              <h2 className="text-sm font-semibold text-azota-text">Khác</h2>
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-azota-text">Ẩn thống kê số lượt làm đề</span>
                <Toggle checked={cfg.hide_attempt_count} onChange={(v) => setCfg({ ...cfg, hide_attempt_count: v })} />
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-azota-text">Ẩn bảng xếp hạng</span>
                <Toggle checked={cfg.hide_leaderboard} onChange={(v) => setCfg({ ...cfg, hide_leaderboard: v })} />
              </div>
              <div>
                <label className="block text-xs text-azota-muted mb-1">Thêm thông tin tiêu đề</label>
                <input
                  value={cfg.header_note}
                  onChange={(e) => setCfg({ ...cfg, header_note: e.target.value })}
                  placeholder="VD: Kiểm tra nghiêm túc, không sử dụng tài liệu."
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                />
              </div>
              <div>
                <label className="block text-xs text-azota-muted mb-1">Thông báo trước khi vào thi</label>
                <textarea
                  value={cfg.pre_exam_notice}
                  onChange={(e) => setCfg({ ...cfg, pre_exam_notice: e.target.value })}
                  rows={2}
                  placeholder="Nội dung hiển thị ở màn hình trước khi bấm Bắt đầu thi..."
                  className="w-full rounded-xl bg-azota-canvas border border-azota-border px-3 py-2 text-sm text-azota-text"
                />
              </div>
            </section>
          </div>

          {/* Right sticky MỤC LỤC matching Azota screenshots 5-9 */}
          <aside className="lg:sticky lg:top-[76px] rounded-2xl bg-azota-card border border-azota-border p-4 space-y-3">
            <div className="text-xs font-bold  text-azota-muted px-2">
              Mục lục
            </div>
            <nav className="space-y-1">
              {TOC.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={() => setActiveSec(item.id)}
                  className={`block px-3 py-2 rounded-lg text-xs font-medium transition ${
                    activeSec === item.id
                      ? "bg-azota-blue/20 text-blue-700 dark:text-blue-300"
                      : "text-azota-muted hover:bg-white/5 hover:text-azota-text"
                  }`}
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="flex items-center gap-2 pt-3 border-t border-azota-borderSubtle">
              <button
                type="button"
                disabled={saving}
                onClick={() => save(false)}
                className="flex-1 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text disabled:opacity-60"
              >
                Lưu nháp
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => save(true)}
                className="flex-1 h-9 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white inline-flex items-center justify-center gap-1 disabled:opacity-60"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Xuất bản
              </button>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
