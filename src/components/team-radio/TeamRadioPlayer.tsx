"use client";

import { useRef, useState, useCallback } from "react";
import { useRaceStore } from "@/stores/raceStore";
import { RadioMessage } from "./RadioMessage";

export function TeamRadioPlayer() {
  const { teamRadios } = useRaceStore();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);

  const messages = teamRadios.slice(-20).reverse();

  const handlePlay = useCallback(
    (url: string) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (playingUrl === url) {
        audio.pause();
        setPlayingUrl(null);
      } else {
        audio.src = url;
        audio.play().catch(() => {});
        setPlayingUrl(url);
      }
    },
    [playingUrl],
  );

  const handleEnded = useCallback(() => {
    setPlayingUrl(null);
  }, []);

  return (
    <div className="rounded-lg border border-border bg-surface h-full flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <span className="text-[10px] font-bold uppercase tracking-widest text-text-muted">
          Team Radio
        </span>
        <button
          onClick={() => setAutoPlay(!autoPlay)}
          className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded transition-colors ${
            autoPlay
              ? "bg-accent/15 text-accent"
              : "bg-surface-elevated text-text-muted hover:text-text-secondary"
          }`}
        >
          Auto {autoPlay ? "ON" : "OFF"}
        </button>
      </div>

      <audio ref={audioRef} onEnded={handleEnded} />

      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-text-muted text-xs gap-1">
            <span>No team radio available</span>
            <span className="text-[9px] opacity-60">
              Radio data may not be available for this session
            </span>
          </div>
        ) : (
          messages.map((radio, i) => (
            <RadioMessage
              key={`${radio.date}-${i}`}
              radio={radio}
              isPlaying={playingUrl === radio.recording_url}
              onPlay={handlePlay}
            />
          ))
        )}
      </div>
    </div>
  );
}
