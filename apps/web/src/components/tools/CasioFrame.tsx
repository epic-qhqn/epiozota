"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

interface CasioFrameProps {
  emuModelId: string;
  modelLabel?: string;
  themeColor?: string | null;
  customImage?: string | null;
  soundEnabled?: boolean;
  disablePointerEvents?: boolean;
  resetNonce?: number;
  width?: number;
  height?: number;
  className?: string;
}

export function CasioFrame({
  emuModelId,
  modelLabel = "Casio Emulator",
  themeColor,
  customImage,
  soundEnabled = true,
  disablePointerEvents = false,
  resetNonce = 0,
  width = 350,
  height = 678,
  className = "",
}: CasioFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
  }, [emuModelId, resetNonce]);

  const postConfig = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      {
        type: "epiozota-calc-theme",
        color: themeColor || "original",
        image: customImage || "",
      },
      window.location.origin
    );
    win.postMessage(
      {
        type: "epiozota-calc-sound",
        enabled: soundEnabled,
      },
      window.location.origin
    );
  }, [themeColor, customImage, soundEnabled]);

  useEffect(() => {
    postConfig();
  }, [postConfig]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (ev.data?.type === "epiozota-calc-ready") {
        setReady(true);
        postConfig();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [postConfig]);

  const handleLoad = () => {
    postConfig();
    // Retry once after iframe embed script finishes attaching overlay
    setTimeout(postConfig, 250);
    // Safety fallback in case ready message arrives before listener attaches
    setTimeout(() => setReady(true), 1500);
  };

  const handleFocusFrame = () => {
    try {
      iframeRef.current?.focus();
      iframeRef.current?.contentWindow?.postMessage(
        { type: "epiozota-calc-focus" },
        window.location.origin
      );
    } catch {
      // Ignore focus errors on unloaded frame
    }
  };

  return (
    <div
      onClick={handleFocusFrame}
      className={`relative select-none ${className}`}
      style={{ width, height }}
    >
      {!ready && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span className="rounded-full bg-azota-card/90 border border-azota-border px-3 py-1.5 text-[11px] font-semibold text-azota-muted shadow-lg">
            Đang khởi động ROM...
          </span>
        </div>
      )}
      <iframe
        key={`${emuModelId}-${resetNonce}`}
        ref={iframeRef}
        src={`/calc-emu/index.html?model=${encodeURIComponent(emuModelId)}&embed=1`}
        title={modelLabel}
        onLoad={handleLoad}
        style={{ colorScheme: "normal" }}
        className={`w-full h-full border-0 bg-transparent block ${
          disablePointerEvents ? "pointer-events-none" : ""
        }`}
        allow="clipboard-write"
      />
    </div>
  );
}
