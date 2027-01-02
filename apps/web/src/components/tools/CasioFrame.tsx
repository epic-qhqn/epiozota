"use client";

import React, { useCallback, useEffect, useRef } from "react";

interface CasioFrameProps {
  emuModelId: string;
  modelLabel?: string;
  themeColor?: string | null;
  customImage?: string | null;
  width?: number;
  height?: number;
  className?: string;
}

export function CasioFrame({
  emuModelId,
  modelLabel = "Casio Emulator",
  themeColor,
  customImage,
  width = 350,
  height = 678,
  className = "",
}: CasioFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const postTheme = useCallback(() => {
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
  }, [themeColor, customImage]);

  useEffect(() => {
    postTheme();
  }, [postTheme]);

  const handleLoad = () => {
    postTheme();
    // Retry once after iframe embed script finishes attaching overlay
    setTimeout(postTheme, 250);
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
      <iframe
        ref={iframeRef}
        src={`/calc-emu/index.html?model=${encodeURIComponent(emuModelId)}&embed=1`}
        title={modelLabel}
        onLoad={handleLoad}
        className="w-full h-full border-0 bg-transparent block"
        allow="clipboard-write"
      />
    </div>
  );
}
