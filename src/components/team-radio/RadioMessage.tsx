"use client";

import type { TeamRadio } from "@/types/f1";
import { useRaceStore } from "@/stores/raceStore";
import { formatTime } from "@/lib/formatters";

interface Props {
  radio: TeamRadio;
  isPlaying: boolean;
  onPlay: (url: string) => void;
}

export function RadioMessage({ radio, isPlaying, onPlay }: Props) {
  const { drivers } = useRaceStore();
  const driver = drivers.get(radio.driver_number);
  const teamColor = driver ? `#${driver.team_colour}` : "#67676d";

  return (
    <div className="flex items-center gap-2.5 px-3 py-2 border-b border-border-subtle hover:bg-surface-elevated/50 transition-colors">
      {/* Team color dot + driver */}
      <div className="flex items-center gap-1.5 w-14 shrink-0">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: teamColor }}
        />
        <span className="text-[11px] font-bold">
          {driver?.name_acronym ?? "???"}
        </span>
      </div>

      {/* Timestamp */}
      <span className="text-[9px] font-mono text-text-muted tabular-nums">
        {formatTime(radio.date)}
      </span>

      {/* Play button */}
      <button
        onClick={() => onPlay(radio.recording_url)}
        className={`ml-auto w-7 h-7 flex items-center justify-center rounded-full transition-all ${
          isPlaying
            ? "bg-accent text-white shadow-md shadow-accent/30"
            : "bg-surface-elevated text-text-muted hover:text-text-primary hover:bg-surface-hover"
        }`}
      >
        <span className="text-[10px]">{isPlaying ? "\u23F8" : "\u25B6"}</span>
      </button>
    </div>
  );
}
