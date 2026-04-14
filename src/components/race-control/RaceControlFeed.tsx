"use client";

import { useRef, useEffect, useState, useCallback } from "react";
import { useRaceStore } from "@/stores/raceStore";
import { RaceControlMessageRow } from "./RaceControlMessage";
import { formatTime } from "@/lib/formatters";

export function RaceControlFeed() {
  const { raceControlMessages } = useRaceStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  const messages = raceControlMessages.slice(-50);

  // Split into pre-race and in-race messages
  const sessionStartIdx = messages.findIndex(
    (m) =>
      m.message?.toUpperCase().includes("SESSION STARTED") ||
      m.message?.toUpperCase().includes("GREEN LIGHT"),
  );

  const preRace = sessionStartIdx > 0 ? messages.slice(0, sessionStartIdx) : [];
  const inRace = sessionStartIdx > 0 ? messages.slice(sessionStartIdx) : messages;

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    setAutoScroll(isAtBottom);
  }, []);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, autoScroll]);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      setAutoScroll(true);
    }
  }, []);

  return (
    <div className="rounded-lg border border-border bg-surface flex flex-col h-full overflow-hidden relative">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <span className="text-[10px] font-bold uppercase tracking-widest text-text-muted">
          Race Control
        </span>
        <span className="text-[10px] text-text-muted font-mono tabular-nums">
          {messages.length}
        </span>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto"
        onScroll={handleScroll}
      >
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-text-muted text-xs">
            No messages
          </div>
        ) : (
          <>
            {/* Pre-race messages displayed compactly */}
            {preRace.length > 0 && (
              <div className="border-b border-border px-3 py-1.5 bg-surface-elevated/50">
                <div className="text-[8px] font-bold uppercase tracking-widest text-text-muted mb-1">
                  Pre-session
                </div>
                {preRace.map((msg, i) => (
                  <div
                    key={`pre-${msg.date}-${i}`}
                    className="text-[9px] text-text-muted leading-relaxed flex gap-1.5"
                  >
                    <span className="font-mono tabular-nums shrink-0 opacity-60">
                      {formatTime(msg.date)}
                    </span>
                    <span className="truncate">{msg.message}</span>
                  </div>
                ))}
              </div>
            )}

            {/* In-race messages displayed normally */}
            {inRace.map((msg, i) => (
              <RaceControlMessageRow
                key={`${msg.date}-${i}`}
                message={msg}
              />
            ))}
          </>
        )}
      </div>

      {!autoScroll && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-accent text-white text-[9px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-lg shadow-accent/25"
        >
          New messages
        </button>
      )}
    </div>
  );
}
