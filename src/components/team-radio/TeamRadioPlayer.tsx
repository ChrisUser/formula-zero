"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { Empty } from "@/components/Panel";
import { teamColor } from "@/lib/constants";
import { formatTime } from "@/lib/formatters";
import { usePlayer } from "@/stores/player";

/** Stays mounted while its tab is hidden so auto-play keeps working. */
export function TeamRadioPlayer({ hidden }: { hidden: boolean }) {
  const snapshot = usePlayer((s) => s.snapshot);
  const running = usePlayer((s) => s.playing);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const previousCount = useRef(0);

  const radios = snapshot?.radios ?? [];
  const latest = radios.at(-1)?.recording_url;

  const play = (url: string) => {
    const el = audio.current;
    if (!el) return;
    setFailed(null);
    el.src = url;
    el.play().then(() => setPlaying(url), () => { setPlaying(null); setFailed(url); });
  };

  useEffect(() => {
    const arrived = radios.length - previousCount.current;
    previousCount.current = radios.length;
    // One or two new clips means playback moved on; more means the user seeked.
    if (autoPlay && running && latest && arrived > 0 && arrived < 3 && audio.current?.paused) play(latest);
  }, [radios.length, autoPlay, running, latest]);

  return (
    <div className={hidden ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
      <audio ref={audio} onEnded={() => setPlaying(null)} />
      <label className="flex shrink-0 cursor-pointer items-center gap-2 border-b border-border-subtle px-3 py-1.5 text-[11px] text-text-muted">
        <input type="checkbox" checked={autoPlay} onChange={(e) => setAutoPlay(e.target.checked)} className="accent-accent" />
        Play new messages automatically
      </label>
      {radios.length === 0 ? <Empty>Team radio clips appear here at the moment they were broadcast.</Empty> : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {radios.toReversed().map((radio) => {
            const driver = snapshot?.drivers.find((d) => d.driver.driver_number === radio.driver_number)?.driver;
            const url = radio.recording_url;
            const active = playing === url;
            const name = driver?.name_acronym ?? `#${radio.driver_number}`;
            return (
              <li key={url} className="flex items-center gap-2.5 border-b border-border-subtle px-3 py-1">
                <span className="h-4 w-1 rounded-sm" style={{ backgroundColor: teamColor(driver?.team_colour) }} />
                <span className="w-10 text-xs font-bold">{name}</span>
                <time dateTime={radio.date} className="font-mono text-[10px] tabular-nums text-text-muted">{formatTime(radio.date)}</time>
                {failed === url && <span className="text-[11px] text-red-slow">Clip unavailable</span>}
                <button
                  type="button" aria-label={`${active ? "Stop" : "Play"} ${name} radio`}
                  onClick={() => { if (active) { audio.current?.pause(); setPlaying(null); } else play(url); }}
                  className={`ml-auto inline-flex size-8 items-center justify-center rounded-md transition-colors ${active ? "bg-accent text-white" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"}`}
                >
                  <Icon name={active ? "pause" : "play"} size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
