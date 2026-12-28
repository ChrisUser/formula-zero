"use client";

import { IconButton } from "@/components/icons";
import { STATUS } from "@/lib/constants";
import { formatDuration } from "@/lib/formatters";
import { SPEEDS, usePlayer, type Speed } from "@/stores/player";

export function PlaybackBar() {
  const { time, start, end, playing, speed, spans, lapStarts, live, followingLive, togglePlay, seek, setSpeed, goLive } = usePlayer();
  const span = Math.max(1, end - start);
  const percent = (t: number) => Math.min(100, Math.max(0, ((t - start) / span) * 100));
  const every = [5, 10, 20].find((s) => lapStarts.length / s <= 8) ?? 25;
  const lap = lapStarts.findLastIndex((t) => t <= time) + 1;

  const skipLap = (step: 1 | -1) => {
    if (!lapStarts.length) return seek(time + step * 60_000);
    // Going back first returns to the start of the current lap.
    const index = step === 1 ? lap : time - lapStarts[lap - 1] > 3_000 ? lap - 1 : lap - 2;
    seek(lapStarts[index] ?? (step === 1 ? end : start));
  };

  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-surface px-3 py-2 md:flex-nowrap">
      <div className="flex gap-1">
        <IconButton icon="back" label={lapStarts.length ? "Previous lap" : "Back one minute"} onClick={() => skipLap(-1)} />
        <IconButton icon={playing ? "pause" : "play"} label={playing ? "Pause (Space)" : "Play (Space)"} onClick={togglePlay} className="!bg-accent !text-white hover:!bg-accent-hover" />
        <IconButton icon="forward" label={lapStarts.length ? "Next lap" : "Forward one minute"} onClick={() => skipLap(1)} />
      </div>
      <span className="font-mono text-xs tabular-nums text-text-secondary">{formatDuration(time - start)}</span>

      <div className="relative order-last w-full min-w-0 pb-4 pt-1.5 md:order-none md:w-auto md:flex-1">
        <div className="absolute inset-x-0 top-[13px] h-1.5 overflow-hidden rounded-full bg-surface-hover">
          {spans.filter((s) => s.from < time && s.status !== "clear" && s.status !== "finished").map((s) => (
            <span key={s.from} title={STATUS[s.status].label} className="absolute inset-y-0"
              style={{ left: `${percent(s.from)}%`, width: `max(2px, ${percent(Math.min(s.to, time)) - percent(s.from)}%)`, backgroundColor: STATUS[s.status].color }} />
          ))}
        </div>
        <input
          type="range" min={start} max={end} step={1000} value={time} onChange={(e) => seek(Number(e.target.value))}
          aria-label="Session time" aria-valuetext={`${formatDuration(time - start)}${lap > 0 ? `, lap ${lap}` : ""}`}
          className="scrubber relative block h-5 w-full"
        />
        {lapStarts.map((t, i) => (i + 1) % every === 0 && Number.isFinite(t) && (
          <span key={i} className="absolute bottom-0 -translate-x-1/2 font-mono text-[10px] text-text-muted" style={{ left: `${percent(t)}%` }}>L{i + 1}</span>
        ))}
      </div>

      <span className="hidden font-mono text-xs tabular-nums text-text-muted md:inline">{formatDuration(end - start)}</span>
      {live && (
        <button type="button" onClick={goLive} disabled={followingLive}
          className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-text-primary enabled:bg-accent enabled:hover:bg-accent-hover">
          {followingLive ? "Live" : "Go to live"}
        </button>
      )}
      <label className="ml-auto flex items-center gap-1.5 text-xs text-text-muted md:ml-0">
        Speed
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value) as Speed)}
          className="rounded-md border border-border bg-surface-elevated px-1.5 py-1.5 font-mono text-xs text-text-primary">
          {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
        </select>
      </label>
    </footer>
  );
}
