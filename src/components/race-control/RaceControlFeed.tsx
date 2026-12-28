"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Empty } from "@/components/Panel";
import { formatTime } from "@/lib/formatters";
import { usePlayer } from "@/stores/player";
import type { RaceControlMessage } from "@/types/f1";

function mark(m: RaceControlMessage): { icon: IconName; color: string } {
  const text = m.message?.toUpperCase() ?? "";
  if (m.flag === "RED") return { icon: "flag", color: "text-red-slow" };
  if (m.flag?.includes("YELLOW")) return { icon: "flag", color: "text-yellow-normal" };
  if (m.flag === "GREEN" || m.flag === "CLEAR") return { icon: "flag", color: "text-green-best" };
  if (m.flag === "BLUE") return { icon: "flag", color: "text-tire-wet" };
  if (m.flag) return { icon: "flag", color: "text-text-primary" };
  if (m.category === "SafetyCar") return { icon: "car", color: "text-orange-400" };
  if (/PENALTY|INVESTIGAT|DELETED|INCIDENT/.test(text)) return { icon: "warning", color: "text-yellow-normal" };
  return { icon: "info", color: "text-text-muted" };
}

export function RaceControlFeed() {
  const messages = usePlayer((s) => s.snapshot?.raceControl) ?? [];
  const [important, setImportant] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(true);

  // Blue flags and sector all-clears drown everything else in a race.
  const shown = messages.filter((m) => !important || (m.flag !== "BLUE" && !(m.flag === "CLEAR" && m.scope === "Sector")));
  const count = shown.length;

  useEffect(() => {
    const el = scroller.current;
    if (!el || !pinned) return;
    // Also re-pins when a hidden panel becomes visible or is resized.
    const observer = new ResizeObserver(() => el.scrollTo({ top: el.scrollHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, [count, pinned]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <label className="flex shrink-0 cursor-pointer items-center gap-2 border-b border-border-subtle px-3 py-1.5 text-[11px] text-text-muted">
        <input type="checkbox" checked={important} onChange={(e) => setImportant(e.target.checked)} className="accent-accent" />
        Hide blue flags and sector all-clears
      </label>
      {count === 0 ? <Empty>Flags, penalties and steward decisions appear here as they happen.</Empty> : (
        <div
          ref={scroller} tabIndex={0} aria-label="Race control messages" className="min-h-0 flex-1 overflow-y-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < 40);
          }}
        >
          <ul>
            {shown.map((m, i) => {
              const { icon, color } = mark(m);
              return (
                <li key={`${m.date}-${i}`} className="grid grid-cols-[16px_54px_1fr] items-baseline gap-2 border-b border-border-subtle px-3 py-1.5 text-xs">
                  <Icon name={icon} size={14} className={`mt-0.5 self-start ${color}`} />
                  <time dateTime={m.date} className="font-mono text-[10px] tabular-nums text-text-muted">{formatTime(m.date)}</time>
                  <span className="leading-snug text-text-secondary">{m.message}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!pinned && count > 0 && (
        <button
          type="button" onClick={() => setPinned(true)}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-md bg-surface-hover px-3 py-1.5 text-xs font-medium text-text-primary shadow-[0_4px_12px_rgb(0_0_0/0.4)]"
        >
          Jump to latest
        </button>
      )}
    </div>
  );
}
