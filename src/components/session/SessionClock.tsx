"use client";

import { useEffect, useState } from "react";
import type { Session } from "@/types/f1";

interface SessionClockProps {
  session: Session;
  mode: "countdown" | "status";
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return "Starting...";
  const seconds = Math.floor(ms / 1000);
  const mins = Math.floor(seconds / 60);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}d ${hours % 24}h ${mins % 60}m`;
  if (hours > 0) return `${hours}h ${mins % 60}m`;
  return `${mins}m ${seconds % 60}s`;
}

function formatElapsed(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const mins = Math.floor(seconds / 60);
  const hours = Math.floor(mins / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(mins % 60)}:${pad(seconds % 60)}`;
}

export function SessionClock({ session, mode }: SessionClockProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const start = new Date(session.date_start).getTime();
  const end = new Date(session.date_end).getTime();

  if (mode === "countdown") {
    const diff = start - now;
    return (
      <span className="text-xs text-text-secondary font-mono">
        Next: {session.session_name} in {formatCountdown(diff)}
      </span>
    );
  }

  // Status mode
  if (now < start) {
    return (
      <span className="text-xs text-text-secondary font-mono">
        Starts in {formatCountdown(start - now)}
      </span>
    );
  }

  if (now >= start && now <= end) {
    return (
      <span className="text-xs text-green-400 font-mono">
        {formatElapsed(now - start)}
      </span>
    );
  }

  const duration = end - start;
  return (
    <span className="text-xs text-text-secondary font-mono">
      Ended ({formatElapsed(duration)})
    </span>
  );
}
