"use client";

import { memo } from "react";
import { Headshot } from "@/components/Headshot";
import { Panel } from "@/components/Panel";
import { COMPOUNDS, UNKNOWN_COMPOUND, teamColor } from "@/lib/constants";
import { formatGap, formatLapTime } from "@/lib/formatters";
import type { DriverSnapshot, Snapshot } from "@/lib/timeline";
import { usePlayer } from "@/stores/player";
import { useUIStore } from "@/stores/uiStore";

const ROW = 40;
const GRID = "grid grid-cols-[24px_28px_minmax(56px,1fr)_46px_28px_76px_70px] items-center gap-x-1.5 px-2";

type Pace = "best" | "personal" | "normal" | "none";
const PACE_TEXT: Record<Pace, string> = {
  best: "text-purple-best", personal: "text-green-best", normal: "text-text-primary", none: "text-text-muted",
};
const PACE_BG: Record<Pace, string> = {
  best: "bg-purple-best", personal: "bg-green-best", normal: "bg-yellow-normal", none: "bg-border",
};

const pace = (value: number | null | undefined, personal: number, best: number): Pace =>
  !value ? "none" : value <= best ? "best" : value <= personal ? "personal" : "normal";

const minimum = (row: DriverSnapshot, key: "duration_sector_1" | "duration_sector_2" | "duration_sector_3") =>
  row.laps.reduce((m, l) => Math.min(m, l[key] || Infinity), Infinity);

function Gained({ row }: { row: DriverSnapshot }) {
  if (!row.gridPosition || !row.position || row.retired) return null;
  const delta = row.gridPosition - row.position;
  if (delta === 0) return null;
  return (
    <span className={delta > 0 ? "text-green-best" : "text-red-slow"} title={`Started P${row.gridPosition}`}>
      {delta > 0 ? "▲" : "▼"}{Math.abs(delta)}
    </span>
  );
}

const Row = memo(function Row({ row, index, best, isRace, selected, gapMode, leaderBest }: {
  row: DriverSnapshot; index: number; best: Snapshot["best"]; isRace: boolean;
  selected: boolean; gapMode: "leader" | "interval"; leaderBest: number | null;
}) {
  const { driver, retired } = row;
  const stint = row.stints.at(-1);
  const compound = stint ? (COMPOUNDS[stint.compound] ?? UNKNOWN_COMPOUND) : null;
  const lap = isRace ? row.lastLap : row.bestLap;
  const lapPace = pace(lap?.lap_duration, row.bestLap?.lap_duration ?? Infinity, best[3]);

  let gap: string;
  if (retired) gap = "OUT";
  else if (index === 0) gap = isRace ? "Leader" : "–";
  else if (isRace) gap = formatGap(gapMode === "leader" ? row.interval?.gap_to_leader : row.interval?.interval);
  else gap = row.bestLap?.lap_duration && leaderBest ? formatGap(Math.max(0, row.bestLap.lap_duration - leaderBest)) : "No time";

  return (
    <li
      className="absolute inset-x-0 border-b border-border-subtle motion-safe:transition-transform motion-safe:duration-300"
      style={{ height: ROW, transform: `translateY(${index * ROW}px)` }}
    >
      <button
        type="button" aria-pressed={selected}
        onClick={() => useUIStore.getState().selectDriver(selected ? null : driver.driver_number)}
        className={`${GRID} h-full w-full text-left transition-colors ${selected ? "bg-surface-hover" : "hover:bg-surface-elevated"} ${retired ? "opacity-60" : ""}`}
      >
        <span className="text-right font-mono text-xs font-bold tabular-nums">{retired ? "–" : (row.position ?? "–")}</span>
        <Headshot driver={driver} size={28} />
        <span className="min-w-0 leading-tight">
          <span className="flex items-center gap-1.5 text-xs font-bold">
            <span className="h-3 w-1 shrink-0 rounded-sm" style={{ backgroundColor: teamColor(driver.team_colour) }} />
            {driver.name_acronym}
            <span className="font-mono text-[10px] font-normal"><Gained row={row} /></span>
          </span>
          <span className="block truncate text-[10px] text-text-muted">{driver.team_name}</span>
        </span>
        <span className="flex items-center gap-1 font-mono text-[11px] tabular-nums text-text-secondary">
          {compound && (
            <>
              <span
                className="inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold"
                style={{ backgroundColor: compound.color, color: compound.ink }}
                title={`${stint!.compound.toLowerCase()} tyre, ${row.tyreAge} laps old, ${row.pits.length} stops`}
              >
                {compound.letter}
              </span>
              {row.tyreAge}
            </>
          )}
        </span>
        <span className="flex gap-0.5" title="Sectors of the lap shown">
          {(["duration_sector_1", "duration_sector_2", "duration_sector_3"] as const).map((key, i) => (
            <span key={key} className={`h-3 w-1.5 rounded-sm ${PACE_BG[pace(lap?.[key], minimum(row, key), best[i])]}`} />
          ))}
        </span>
        <span className="text-right font-mono text-[11px] tabular-nums text-text-secondary">{gap}</span>
        <span className={`text-right font-mono text-[11px] tabular-nums ${PACE_TEXT[lapPace]}`}>{formatLapTime(lap?.lap_duration)}</span>
      </button>
    </li>
  );
});

export function TimingTower() {
  const snapshot = usePlayer((s) => s.snapshot);
  const isRace = usePlayer((s) => s.isRace);
  const { selectedDriverNumber, gapMode, toggleGapMode } = useUIStore();
  if (!snapshot) return null;
  const leaderBest = snapshot.drivers[0]?.bestLap?.lap_duration ?? null;

  return (
    <Panel
      title={snapshot.official ? "Official result" : isRace ? "Running order" : "Classification"} className="h-full"
      aside={isRace && (
        <button
          type="button" onClick={toggleGapMode} title="Switch between gap to leader and gap to car ahead (G)"
          className="rounded-md bg-surface-elevated px-2.5 py-1 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          {gapMode === "leader" ? "Gap to leader" : "Gap ahead"}
        </button>
      )}
    >
      <div className={`${GRID} h-7 shrink-0 border-b border-border-subtle text-[10px] text-text-muted`}>
        <span className="text-right">Pos</span><span /><span>Driver</span><span>Tyre</span><span>Sect.</span>
        <span className="text-right">Gap</span><span className="text-right">{isRace ? "Last lap" : "Best lap"}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ol className="relative" style={{ height: snapshot.drivers.length * ROW }}>
          {snapshot.drivers.map((row, index) => (
            <Row
              key={row.driver.driver_number} row={row} index={index} best={snapshot.best} isRace={isRace}
              selected={selectedDriverNumber === row.driver.driver_number} gapMode={gapMode} leaderBest={leaderBest}
            />
          ))}
        </ol>
      </div>
    </Panel>
  );
}
