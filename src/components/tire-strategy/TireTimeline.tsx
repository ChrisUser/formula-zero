"use client";

import { useMemo } from "react";
import { useRaceStore } from "@/stores/raceStore";
import { useUIStore } from "@/stores/uiStore";
import { COMPOUND_COLORS } from "@/lib/constants";

const COMPOUND_LETTERS: Record<string, string> = {
  SOFT: "S",
  MEDIUM: "M",
  HARD: "H",
  INTERMEDIATE: "I",
  WET: "W",
};

export function TireTimeline({ alwaysExpanded }: { alwaysExpanded?: boolean } = {}) {
  const { tireStrategyExpanded, toggleTireStrategy } = useUIStore();
  const { drivers, positions, stints, laps } = useRaceStore();

  const totalLaps = useMemo(() => {
    let max = 0;
    laps.forEach((driverLaps) => {
      for (const lap of driverLaps) {
        if (lap.lap_number > max) max = lap.lap_number;
      }
    });
    return max || 1;
  }, [laps]);

  const sortedDrivers = useMemo(() => {
    const list = Array.from(drivers.values());
    return list.sort((a, b) => {
      const posA = positions.get(a.driver_number)?.position ?? 99;
      const posB = positions.get(b.driver_number)?.position ?? 99;
      return posA - posB;
    });
  }, [drivers, positions]);

  if (drivers.size === 0) return null;

  const isExpanded = alwaysExpanded || tireStrategyExpanded;

  return (
    <div className="rounded-lg border border-border bg-surface overflow-hidden h-full flex flex-col">
      {!alwaysExpanded && (
        <button
          onClick={toggleTireStrategy}
          className="flex items-center justify-between w-full px-3 py-2 border-b border-border text-[10px] font-bold uppercase tracking-widest text-text-muted hover:text-text-secondary transition-colors shrink-0"
        >
          <span>Tire Strategy</span>
          <span className="text-[8px]">
            {tireStrategyExpanded ? "\u25B2" : "\u25BC"}
          </span>
        </button>
      )}
      {alwaysExpanded && (
        <div className="flex items-center px-3 py-2 border-b border-border text-[10px] font-bold uppercase tracking-widest text-text-muted shrink-0">
          Tire Strategy
        </div>
      )}

      {isExpanded && (
        <div className="flex flex-col flex-1 min-h-0">
          {/* Sticky lap axis at top */}
          <div className="flex items-center gap-2 px-3 py-1 border-b border-border-subtle bg-surface sticky top-0 z-10 shrink-0">
            <div className="w-14 shrink-0 text-[8px] text-text-muted font-bold uppercase">Laps</div>
            <div className="flex-1 flex justify-between text-[8px] text-text-muted font-mono">
              <span>0</span>
              <span>{Math.round(totalLaps / 4)}</span>
              <span>{Math.round(totalLaps / 2)}</span>
              <span>{Math.round((totalLaps * 3) / 4)}</span>
              <span>{totalLaps}</span>
            </div>
          </div>

          {/* Scrollable driver stint bars */}
          <div className="overflow-y-auto overflow-x-auto flex-1 px-3 py-1.5 space-y-[3px]">
            {sortedDrivers.map((driver) => {
              const driverStints = stints.get(driver.driver_number) || [];
              const pos = positions.get(driver.driver_number)?.position;
              const teamColor = `#${driver.team_colour}`;

              return (
                <div key={driver.driver_number} className="flex items-center gap-2 h-[22px]">
                  <div className="w-14 shrink-0 flex items-center gap-1 text-[9px]">
                    <span className="font-mono text-text-muted w-4 text-right">{pos ?? "?"}</span>
                    <span className="font-bold" style={{ color: teamColor }}>{driver.name_acronym}</span>
                  </div>
                  <div className="flex-1 flex h-[18px] rounded overflow-hidden bg-surface-elevated">
                    {driverStints
                      .sort((a, b) => a.stint_number - b.stint_number)
                      .map((stint) => {
                        const stintLaps = (stint.lap_end || totalLaps) - stint.lap_start;
                        const widthPct = (stintLaps / totalLaps) * 100;
                        const color = COMPOUND_COLORS[stint.compound] || "#888";
                        const letter = COMPOUND_LETTERS[stint.compound] || "?";
                        const isDark = stint.compound === "SOFT" || stint.compound === "WET";
                        return (
                          <div
                            key={stint.stint_number}
                            className="flex items-center justify-center text-[8px] font-bold shrink-0 overflow-hidden"
                            style={{ width: `${widthPct}%`, minWidth: 18, backgroundColor: color, color: isDark ? "#fff" : "#000" }}
                            title={`${stint.compound}: Lap ${stint.lap_start}-${stint.lap_end || "?"}`}
                          >
                            {widthPct > 8 ? `${letter} ${stintLaps}` : letter}
                          </div>
                        );
                      })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
