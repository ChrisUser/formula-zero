"use client";

import { Empty } from "@/components/Panel";
import { COMPOUNDS, UNKNOWN_COMPOUND } from "@/lib/constants";
import { usePlayer } from "@/stores/player";
import { useUIStore } from "@/stores/uiStore";

export function TireTimeline() {
  const snapshot = usePlayer((s) => s.snapshot);
  const totalLaps = usePlayer((s) => s.totalLaps);
  const selected = useUIStore((s) => s.selectedDriverNumber);
  if (!snapshot?.drivers.some((d) => d.stints.length)) return <Empty>Tyre stints appear here once the cars are on track.</Empty>;
  const scale = Math.max(1, totalLaps, snapshot.leaderLap);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
      <div className="sticky top-0 z-10 ml-10 flex justify-between bg-surface py-1.5 font-mono text-[10px] tabular-nums text-text-muted">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f}>{f ? Math.round(scale * f) : "Lap 0"}</span>)}
      </div>
      <ul className="space-y-1">
        {snapshot.drivers.map(({ driver, stints, retired }) => (
          <li key={driver.driver_number} className={`flex h-5 items-center ${selected && selected !== driver.driver_number ? "opacity-60" : ""}`}>
            <span className={`w-10 shrink-0 text-xs font-bold ${retired ? "text-text-muted" : ""}`}>{driver.name_acronym}</span>
            <span className="flex h-4 flex-1 gap-0.5">
              {stints.map((s) => {
                const laps = Math.max(0, s.lap_end - s.lap_start + 1);
                const width = (laps / scale) * 100;
                const { letter, color, ink } = COMPOUNDS[s.compound] ?? UNKNOWN_COMPOUND;
                return (
                  <span
                    key={s.stint_number}
                    title={`${(s.compound ?? "unknown").toLowerCase()}, laps ${s.lap_start} to ${s.lap_end}${s.tyre_age_at_start ? `, ${s.tyre_age_at_start} laps old when fitted` : ""}`}
                    className="flex items-center justify-center rounded-[3px] text-[10px] font-bold"
                    style={{ width: `${width}%`, backgroundColor: color, color: ink }}
                  >
                    {width > 9 ? `${letter} ${laps}` : width > 3 ? letter : ""}
                  </span>
                );
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
