"use client";

import { Headshot } from "@/components/Headshot";
import { Empty, Panel } from "@/components/Panel";
import { TelemetrySkeleton } from "@/components/Skeleton";
import { getDrsState, teamColor } from "@/lib/constants";
import { formatLapTime } from "@/lib/formatters";
import { carSample, carState, usePlayer } from "@/stores/player";
import { useUIStore } from "@/stores/uiStore";

function Meter({ label, value, max, text, color }: { label: string; value: number; max: number; text: string; color: string }) {
  return (
    <div className="grid grid-cols-[56px_1fr_52px] items-center gap-2 text-xs">
      <span className="text-text-muted">{label}</span>
      <span className="h-2 overflow-hidden rounded-full bg-surface-elevated">
        <span className={`block h-full origin-left rounded-full motion-safe:transition-transform motion-safe:duration-200 ${color}`} style={{ transform: `scaleX(${Math.min(1, value / max)})` }} />
      </span>
      <span className="text-right font-mono tabular-nums text-text-secondary">{text}</span>
    </div>
  );
}

export function TelemetryPanel() {
  const number = useUIStore((s) => s.selectedDriverNumber);
  const time = usePlayer((s) => s.time);
  const live = usePlayer((s) => s.live);
  const row = usePlayer((s) => s.snapshot?.drivers.find((d) => d.driver.driver_number === number));

  if (!number || !row) {
    return (
      <Panel title="Telemetry" className="h-full">
        <Empty>Select a driver in the standings or on the track to see speed, gear, throttle and brake.</Empty>
      </Panel>
    );
  }

  const { driver } = row;
  const car = carSample(number, time);
  const state = carState(number, time);
  const pit = row.pits.at(-1);
  const facts: [string, string][] = [
    ["Best lap", formatLapTime(row.bestLap?.lap_duration)],
    ["Speed trap", row.lastLap?.st_speed ? `${row.lastLap.st_speed} km/h` : "–"],
    ["Stops", String(row.pits.length)],
    pit?.lane_duration && !pit.stop_duration
      ? ["Pit lane time", `${pit.lane_duration.toFixed(1)} s`]
      : ["Last stop", pit?.stop_duration ? `${pit.stop_duration.toFixed(1)} s` : "–"],
  ];

  return (
    <Panel title="Telemetry" className="h-full" aside={<span className="text-[11px] text-text-muted">Lap {row.currentLap || "–"}</span>}>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
        <div className="flex items-center gap-3">
          <Headshot driver={driver} size={44} />
          <div className="min-w-0">
            <p className="truncate font-semibold">{driver.full_name}</p>
            <p className="flex items-center gap-1.5 text-xs text-text-muted">
              <span className="h-3 w-1 rounded-sm" style={{ backgroundColor: teamColor(driver.team_colour) }} />
              #{driver.driver_number}, {driver.team_name}
            </p>
          </div>
        </div>

        {car ? (
          <>
            <div className="flex items-end gap-6">
              <p className="leading-none"><span className="text-4xl font-semibold">{car.speed}</span> <span className="text-xs text-text-muted">km/h</span></p>
              <p className="leading-none"><span className="text-4xl font-semibold">{car.gear || "N"}</span> <span className="text-xs text-text-muted">gear</span></p>
              {car.drs !== null && (
                <p className={`ml-auto rounded px-2 py-1 text-xs font-semibold ${getDrsState(car.drs) === "open" ? "bg-green-best text-background" : "bg-surface-elevated text-text-muted"}`}>
                  DRS {getDrsState(car.drs)}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Meter label="Throttle" value={car.throttle} max={100} text={`${car.throttle}%`} color="bg-green-best" />
              <Meter label="Brake" value={car.brake} max={100} text={car.brake ? "On" : "Off"} color="bg-red-slow" />
              <Meter label="Engine" value={car.rpm} max={13_500} text={car.rpm.toLocaleString("en")} color="bg-text-secondary" />
            </div>
          </>
        ) : !live && (state === "loading" || state === "idle") ? (
          <TelemetrySkeleton />
        ) : (
          <p className="py-6 text-center text-xs text-text-muted">
            {live ? "Speed, gear and pedal data are published after the session." : state === "error" ? "Car data did not load. Retrying shortly." : "The car is not transmitting at this moment."}
          </p>
        )}

        <dl className="mt-auto grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border-subtle pt-3 text-xs">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-text-muted">{label}</dt>
              <dd className="font-mono tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}
