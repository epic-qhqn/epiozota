"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import type { ScannedGeminiModel } from "@/lib/ai/userGeminiKey";

interface AiKeyState {
  configured: boolean;
  key_hint: string;
  is_valid: boolean;
  selected_model: string;
  default_lowest_model: string;
  available_models: ScannedGeminiModel[];
  last_scanned_at: string | null;
  ai_globally_enabled: boolean;
  usage: { calls: number; total_tokens: number };
}

function tierBadge(tier: ScannedGeminiModel["tier"]) {
  if (tier === "lowest") {
    return {
      label: "Tiết kiệm",
      cls: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
    };
  }
  if (tier === "standard") {
    return {
      label: "Tiêu chuẩn",
      cls: "bg-blue-500/15 border-blue-500/30 text-blue-400",
    };
  }
  return {
    label: "Nâng cao",
    cls: "bg-amber-500/15 border-amber-500/30 text-amber-400",
  };
}

export function GeminiKeySettings({
  onFlash,
}: {
  onFlash: (kind: "ok" | "err", text: string) => void;
}) {
  const [state, setState] = useState<AiKeyState | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [savingModel, setSavingModel] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [scanError, setScanError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const loadState = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/account/ai-key", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as AiKeyState;
        setState(data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadState();
  }, []);

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "").trim();
      if (!raw) {
        setScanError("File tải lên rỗng.");
        return;
      }
      setApiKeyInput(raw);
      setScanError("");
      onFlash("ok", `Đã đọc nội dung từ file ${file.name}. Bấm "Quét & Kiểm tra Key" để xác thực.`);
    };
    reader.readAsText(file, "utf-8");
  };

  const handleScan = async (rescan = false) => {
    setScanError("");
    if (!rescan && !apiKeyInput.trim()) {
      setScanError("Vui lòng nhập hoặc tải file Gemini API Key.");
      return;
    }
    setScanning(true);
    try {
      const res = await fetch("/api/account/ai-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rescan ? { rescan: true } : { api_key: apiKeyInput }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setScanError(data.error || "API key không hợp lệ.");
        onFlash("err", data.error || "Không xác thực được API key.");
        return;
      }
      setState(data as AiKeyState);
      setApiKeyInput("");
      setShowKey(false);
      onFlash(
        "ok",
        `Key hợp lệ! Tìm thấy ${data.available_models.length} model và mặc định chọn model thấp nhất (${data.default_lowest_model}).`
      );
    } catch {
      setScanError("Lỗi kết nối máy chủ khi quét API key.");
    } finally {
      setScanning(false);
    }
  };

  const handleSelectModel = async (modelId: string) => {
    if (!state || state.selected_model === modelId) return;
    setSavingModel(true);
    setScanError("");
    try {
      const res = await fetch("/api/account/ai-key", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selected_model: modelId }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFlash("err", data.error || "Không lưu được model.");
        return;
      }
      setState(data as AiKeyState);
      onFlash("ok", `Đã chuyển sang model ${modelId}.`);
    } finally {
      setSavingModel(false);
    }
  };

  const handleDeleteKey = async () => {
    if (!confirm("Xóa Gemini API Key cá nhân khỏi tài khoản này?")) return;
    setRemoving(true);
    try {
      const res = await fetch("/api/account/ai-key", { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setState(data as AiKeyState);
        setApiKeyInput("");
        onFlash("ok", "Đã xóa Gemini API Key khỏi tài khoản.");
      }
    } finally {
      setRemoving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
        Đang tải cấu hình Gemini API Key...
      </div>
    );
  }

  return (
    <div className="space-y-5 min-w-0">
      <div>
        <h1 className="text-lg font-bold text-azota-text flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-azota-purple" />
          <span>Gemini API Key cá nhân</span>
        </h1>
        <p className="text-xs text-azota-muted mt-0.5">
          Mỗi tài khoản tự cung cấp Gemini API Key riêng khi dùng tính năng AI chuẩn hóa câu hỏi.
          Key được mã hóa AES-256-GCM trên máy chủ local.
        </p>
      </div>

      {state && !state.ai_globally_enabled && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Quản trị viên hiện đang tạm tắt tính năng AI toàn hệ thống. Bạn vẫn có thể lưu và quét
            sẵn API key tại đây.
          </span>
        </div>
      )}

      {/* Summary status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-azota-card border border-azota-border p-4 space-y-1">
          <div className="text-[11px] text-azota-muted">Trạng thái Key</div>
          {state?.configured && state.is_valid ? (
            <div className="text-sm font-semibold text-emerald-400 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="font-mono truncate">{state.key_hint}</span>
            </div>
          ) : (
            <div className="text-sm font-semibold text-azota-muted">Chưa cấu hình</div>
          )}
        </div>
        <div className="rounded-2xl bg-azota-card border border-azota-border p-4 space-y-1">
          <div className="text-[11px] text-azota-muted">Model đang dùng</div>
          <div className="text-sm font-semibold text-azota-text font-mono truncate">
            {state?.selected_model || "-"}
          </div>
        </div>
        <div className="rounded-2xl bg-azota-card border border-azota-border p-4 space-y-1">
          <div className="text-[11px] text-azota-muted">Lượt gọi / Token</div>
          <div className="text-sm font-semibold text-azota-text">
            {state?.usage.calls || 0} lượt · {(state?.usage.total_tokens || 0).toLocaleString("vi-VN")} tok
          </div>
        </div>
      </div>

      {/* Upload / Input & Scan card */}
      <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-azota-muted">
            Tải lên hoặc nhập API Key
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.env,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileUpload(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="h-8 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Tải file key (.txt/.env/.json)</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <KeyRound className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type={showKey ? "text" : "password"}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                state?.configured
                  ? `Nhập key mới để thay thế (${state.key_hint})...`
                  : "Dán Gemini API Key (AIza...) hoặc tải file ở trên"
              }
              className="w-full h-10 pl-9 pr-10 rounded-xl bg-azota-canvas border border-azota-border text-xs font-mono text-azota-text focus:outline-none focus:border-azota-purple"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-azota-muted hover:text-azota-text"
              title={showKey ? "Ẩn key" : "Hiện key"}
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="button"
            disabled={scanning}
            onClick={() => void handleScan(false)}
            className="h-10 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
            style={{ color: "#ffffff" }}
          >
            {scanning ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Quét &amp; Kiểm tra Key</span>
          </button>
        </div>

        {scanError && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{scanError}</span>
          </div>
        )}

        {state?.configured && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-azota-borderSubtle text-xs">
            <span className="text-azota-muted">
              Quét gần nhất:{" "}
              {state.last_scanned_at
                ? new Date(state.last_scanned_at).toLocaleString("vi-VN")
                : "-"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={scanning}
                onClick={() => void handleScan(true)}
                className="h-8 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} />
                <span>Quét lại model</span>
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={() => void handleDeleteKey()}
                className="h-8 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-400 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa key</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Model list */}
      {state && state.available_models.length > 0 && (
        <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-azota-muted">
                Model khả dụng ({state.available_models.length})
              </div>
              <p className="text-[11px] text-azota-muted mt-0.5">
                Hệ thống luôn sắp xếp từ thấp nhất đến cao nhất và mặc định chọn model thấp nhất để
                tiết kiệm hạn mức.
              </p>
            </div>
            {state.default_lowest_model &&
              state.selected_model !== state.default_lowest_model && (
                <button
                  type="button"
                  disabled={savingModel}
                  onClick={() => void handleSelectModel(state.default_lowest_model)}
                  className="h-8 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-400"
                >
                  Về model thấp nhất
                </button>
              )}
          </div>

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {state.available_models.map((m) => {
              const active = state.selected_model === m.id;
              const badge = tierBadge(m.tier);
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={savingModel}
                  onClick={() => void handleSelectModel(m.id)}
                  className={`w-full text-left rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 transition ${
                    active
                      ? "bg-azota-purple/15 border-azota-purple"
                      : "bg-azota-canvas border-azota-borderSubtle hover:border-azota-border"
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        active ? "text-azota-purple" : "text-azota-muted/50"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-azota-text font-mono break-all">
                        {m.id}
                      </div>
                      <div className="text-[11px] text-azota-muted mt-0.5">
                        {m.display_name}
                        {m.input_token_limit
                          ? ` · Input ${(m.input_token_limit / 1000).toFixed(0)}k`
                          : ""}
                        {m.output_token_limit
                          ? ` · Output ${(m.output_token_limit / 1000).toFixed(0)}k`
                          : ""}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {m.is_lowest && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-bold text-emerald-400">
                        Thấp nhất - Mặc định
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
