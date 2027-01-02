"use client";

import React, { createContext, useContext } from "react";
import type { ExamOnlineConfig } from "@/lib/types";

export interface AudioRoomContextValue {
  mode: "preview" | "exam";
  examCode?: string;
  attemptSeed?: number;
  config?: Partial<ExamOnlineConfig>;
  playCounts: Record<string, number>;
  onPlayCountUpdate?: (audioId: string, count: number) => void;
}

const DEFAULT_AUDIO_ROOM_CONTEXT: AudioRoomContextValue = {
  mode: "preview",
  playCounts: {},
};

const AudioRoomContext = createContext<AudioRoomContextValue>(DEFAULT_AUDIO_ROOM_CONTEXT);

export function AudioRoomProvider({
  value,
  children,
}: {
  value: AudioRoomContextValue;
  children: React.ReactNode;
}) {
  return <AudioRoomContext.Provider value={value}>{children}</AudioRoomContext.Provider>;
}

export function useAudioRoom(): AudioRoomContextValue {
  return useContext(AudioRoomContext);
}
