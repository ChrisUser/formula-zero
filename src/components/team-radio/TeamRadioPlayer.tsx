"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Spinner } from "@/components/icons";
import { Empty } from "@/components/Panel";
import { teamColor } from "@/lib/constants";
import { formatTime } from "@/lib/formatters";
import { radioFallback } from "@/lib/radio";
import { usePlayer } from "@/stores/player";

/** Stays mounted while its tab is hidden so auto-play keeps working. */
export function TeamRadioPlayer({ hidden }: { hidden: boolean }) {
  const snapshot = usePlayer((s) => s.snapshot);
  const running = usePlayer((s) => s.playing);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** Choosing another clip cancels the one still loading: its outcome no longer matters. */
  const request = useRef(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const previousCount = useRef(0);

  const radios = snapshot?.radios ?? [];
  const latest = radios.at(-1)?.recording_url;

  const play = async (url: string) => {
    const el = audio.current;
    if (!el) return;
    const id = ++request.current;
    setFailed(null);
    setPlaying(null);
    setLoading(url);
    for (const source of [url, radioFallback(url)]) {
      if (!source) continue;
      el.src = source;
      try {
        await el.play();
        if (id === request.current) { setPlaying(url); setLoading(null); }
        return;
      } catch {
        if (id !== request.current) return;
      }
    }
    setLoading(null);
    setFailed(url);
  };

  const stop = () => {
    request.current++;
    audio.current?.pause();
    setPlaying(null);
    setLoading(null);
  };

  useEffect(() => {
    const arrived = radios.length - previousCount.current;
    previousCount.current = radios.length;
    // One or two new clips means playback moved on; more means the user seeked.
    if (autoPlay && running && latest && arrived > 0 && arrived < 3 && audio.current?.paused) void play(latest);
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
            const busy = loading === url;
            const name = driver?.name_acronym ?? `#${radio.driver_number}`;
            return (
              <li key={url} className="flex items-center gap-2.5 border-b border-border-subtle px-3 py-1">
                <span className="h-4 w-1 rounded-sm" style={{ backgroundColor: teamColor(driver?.team_colour) }} />
                <span className="w-10 text-xs font-bold">{name}</span>
                <time dateTime={radio.date} className="font-mono text-[10px] tabular-nums text-text-muted">{formatTime(radio.date)}</time>
                {failed === url && <span role="alert" className="text-[11px] text-red-slow">Did not load. Try again.</span>}
                <button
                  type="button" aria-label={`${active || busy ? "Stop" : "Play"} ${name} radio`} aria-busy={busy}
                  onClick={() => { if (active || busy) stop(); else void play(url); }}
                  className={`ml-auto inline-flex size-8 items-center justify-center rounded-md transition-colors ${active ? "bg-accent text-white" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"}`}
                >
                  {busy ? <Spinner /> : <Icon name={active ? "pause" : "play"} size={14} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
