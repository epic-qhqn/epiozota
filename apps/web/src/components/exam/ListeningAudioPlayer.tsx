"use client";

import { Headphones, Loader2, Lock, Pause, Play, Volume2, VolumeX } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useAudioRoom } from "./AudioRoomContext";

const SPEEDS = [0.75, 1, 1.25, 1.5];

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function ListeningAudioPlayer({
  audioId,
  src,
  maxPlaysOverride,
  title,
}: {
  audioId: string;
  src?: string;
  maxPlaysOverride?: number | null;
  title?: string | null;
}) {
  const ctx = useAudioRoom();
  const audioRef = useRef<HTMLAudioElement>(null);
  const inPassRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [localError, setLocalError] = useState("");
  const [localCount, setLocalCount] = useState<number>(ctx.playCounts[audioId] || 0);

  useEffect(() => {
    const serverCnt = ctx.playCounts[audioId];
    if (typeof serverCnt === "number") {
      setLocalCount(serverCnt);
    }
  }, [ctx.playCounts, audioId]);

  const effectiveMax =
    maxPlaysOverride !== null && maxPlaysOverride !== undefined
      ? maxPlaysOverride
      : typeof ctx.config?.audio_max_plays === "number"
      ? ctx.config.audio_max_plays
      : 2;

  const isExam = ctx.mode === "exam";
  const lockSeek = isExam && Boolean(ctx.config?.audio_lock_seek);
  const lockPause = isExam && Boolean(ctx.config?.audio_lock_pause);
  const allowSpeed = !isExam || ctx.config?.audio_allow_speed !== false;

  const playsUsed = Math.max(localCount, ctx.playCounts[audioId] || 0);
  const remaining = effectiveMax > 0 ? Math.max(0, effectiveMax - playsUsed) : null;
  const exhausted = isExam && effectiveMax > 0 && remaining === 0 && !inPassRef.current && !playing;

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el || !src) return;
    setLocalError("");

    if (playing) {
      if (lockPause) return;
      el.pause();
      return;
    }

    if (isExam && !inPassRef.current) {
      if (effectiveMax > 0 && playsUsed >= effectiveMax) {
        setLocalError("Bạn đã dùng hết lượt nghe cho đoạn này.");
        return;
      }
      setBusy(true);
      try {
        const res = await fetch(`/api/exams/${ctx.examCode}/audio-play`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audio_id: audioId,
            attempt_seed: ctx.attemptSeed ?? 0,
          }),
        });
        const data = await res.json();
        if (typeof data.play_count === "number") {
          setLocalCount(data.play_count);
          ctx.onPlayCountUpdate?.(audioId, data.play_count);
        }
        if (!res.ok || data.allowed === false) {
          setLocalError(data.error || "Bạn đã dùng hết lượt nghe cho đoạn này.");
          return;
        }
        inPassRef.current = true;
      } catch {
        setLocalError("Không kiểm tra được lượt nghe. Vui lòng thử lại.");
        return;
      } finally {
        setBusy(false);
      }
    }

    try {
      el.playbackRate = speed;
      await el.play();
    } catch {
      setLocalError("Trình duyệt không phát được file âm thanh này.");
    }
  };

  const handleSeek = (val: number) => {
    if (lockSeek || !audioRef.current) return;
    audioRef.current.currentTime = val;
    setCurrentTime(val);
  };

  const handleSpeed = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.muted = next;
      return next;
    });
  };

  if (!src) {
    return (
      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
        <Headphones className="w-4 h-4 shrink-0" />
        <span>Không tìm thấy file âm thanh ({audioId}).</span>
      </div>
    );
  }

  return (
    <div
      data-hl-skip="1"
      className="rounded-xl border border-azota-border bg-azota-canvas/90 p-3.5 space-y-2.5 shadow-sm"
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          inPassRef.current = false;
          setCurrentTime(0);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-azota-text min-w-0">
          <Headphones className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="truncate">{title || "Bài nghe (Listening Audio)"}</span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
            exhausted
              ? "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300"
              : effectiveMax > 0
              ? "bg-sky-500/15 border-sky-500/30 text-sky-700 dark:text-sky-300"
              : "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {exhausted ? (
            <>
              <Lock className="w-3 h-3" /> Hết lượt nghe
            </>
          ) : effectiveMax > 0 ? (
            isExam ? (
              `Còn ${remaining}/${effectiveMax} lượt`
            ) : (
              `Giới hạn: ${effectiveMax} lượt`
            )
          ) : (
            "Không giới hạn lượt"
          )}
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => void handleTogglePlay()}
          disabled={busy || exhausted || (playing && lockPause)}
          aria-label={playing ? "Tạm dừng bài nghe" : "Phát bài nghe"}
          className="w-10 h-10 rounded-full bg-azota-blue hover:bg-azota-blueHover text-white inline-flex items-center justify-center shrink-0 transition disabled:opacity-45"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : playing ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <input
            type="range"
            aria-label="Tiến độ bài nghe"
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(currentTime, duration || 1)}
            disabled={lockSeek}
            onChange={(e) => handleSeek(Number(e.target.value))}
            className="w-full accent-blue-600 disabled:opacity-60 disabled:cursor-not-allowed"
          />
          <div className="flex items-center justify-between text-[11px] font-mono text-azota-muted">
            <span>{fmtTime(currentTime)}</span>
            {lockSeek && (
              <span className="font-sans inline-flex items-center gap-1 text-[10px]">
                <Lock className="w-3 h-3" /> Đã khóa tua
              </span>
            )}
            <span>{fmtTime(duration)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
          className="w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-azota-text inline-flex items-center justify-center shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {allowSpeed && (
          <select
            aria-label="Tốc độ phát"
            value={speed}
            onChange={(e) => handleSpeed(Number(e.target.value))}
            className="h-9 rounded-lg bg-azota-pill border border-azota-border px-1.5 text-xs font-medium text-azota-text shrink-0"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </select>
        )}
      </div>

      {localError && (
        <div className="text-xs text-rose-600 dark:text-rose-300 font-medium">{localError}</div>
      )}
    </div>
  );
}
