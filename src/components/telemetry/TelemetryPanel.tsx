"use client";

import Image from "next/image";
import { useRaceStore } from "@/stores/raceStore";
import { useUIStore } from "@/stores/uiStore";
import { getDrsState } from "@/lib/constants";

export function TelemetryPanel() {
  const { selectedDriverNumber } = useUIStore();
  const { drivers, carData } = useRaceStore();

  if (!selectedDriverNumber) {
    return (
      <div className="rounded-lg border border-border bg-surface h-full flex items-center justify-center">
        <p className="text-xs text-text-muted">
          Select a driver to view telemetry
        </p>
      </div>
    );
  }

  const driver = drivers.get(selectedDriverNumber);
  const data = carData.get(selectedDriverNumber);

  if (!driver) return null;

  const teamColor = `#${driver.team_colour}`;
  const drsState = data ? getDrsState(data.drs) : "off";
  const headshotUrl = driver.headshot_url?.replace("/1col/", "/2col/") || "";

  return (
    <div className="rounded-lg border border-border bg-surface h-full flex flex-col overflow-hidden">
      {/* Team color accent bar */}
      <div className="h-[3px] shrink-0" style={{ backgroundColor: teamColor }} />

      {/* Driver header */}
      <div className="flex items-center gap-3 px-3 py-2 border-b border-border">
        <div className="w-8 h-8 rounded-full overflow-hidden bg-surface-elevated shrink-0">
          {headshotUrl && (
            <Image
              src={headshotUrl}
              alt={driver.name_acronym}
              width={32}
              height={32}
              className="object-cover object-top"
              unoptimized
            />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm">{driver.full_name}</span>
            <span
              className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
              style={{ backgroundColor: teamColor + "30", color: teamColor }}
            >
              #{driver.driver_number}
            </span>
          </div>
          <div className="text-[10px] text-text-muted">{driver.team_name}</div>
        </div>
      </div>

      {/* Telemetry grid */}
      {data ? (
        <div className="flex-1 p-3 grid grid-cols-3 gap-x-4 gap-y-1 content-center">
          {/* Speed */}
          <div className="text-center">
            <div className="text-[9px] uppercase tracking-wider text-text-muted mb-0.5">
              Speed
            </div>
            <div className="text-2xl font-mono font-bold leading-none">
              {data.speed}
            </div>
            <div className="text-[8px] text-text-muted">km/h</div>
          </div>

          {/* Gear */}
          <div className="text-center">
            <div className="text-[9px] uppercase tracking-wider text-text-muted mb-0.5">
              Gear
            </div>
            <div className="text-2xl font-mono font-bold leading-none">
              {data.n_gear === 0 ? "N" : data.n_gear}
            </div>
          </div>

          {/* DRS */}
          <div className="text-center">
            <div className="text-[9px] uppercase tracking-wider text-text-muted mb-0.5">
              DRS
            </div>
            <div
              className={`inline-block text-xs font-bold px-2 py-1 rounded mt-0.5 ${
                drsState === "active"
                  ? "bg-green-500/15 text-green-400"
                  : drsState === "eligible"
                    ? "bg-yellow-500/15 text-yellow-400"
                    : "bg-surface-elevated text-text-muted"
              }`}
            >
              {drsState === "active"
                ? "OPEN"
                : drsState === "eligible"
                  ? "ELIG"
                  : "OFF"}
            </div>
          </div>

          {/* Throttle */}
          <div className="col-span-3 flex items-center gap-2 mt-1">
            <span className="text-[9px] uppercase tracking-wider text-text-muted w-10 shrink-0">
              Thr
            </span>
            <div className="flex-1 h-2 bg-surface-elevated rounded-full overflow-hidden">
              <div
                className="h-full bg-green-500 rounded-full transition-all duration-100"
                style={{ width: `${data.throttle}%` }}
              />
            </div>
            <span className="text-[10px] font-mono w-8 text-right tabular-nums text-text-secondary">
              {data.throttle}%
            </span>
          </div>

          {/* Brake */}
          <div className="col-span-3 flex items-center gap-2">
            <span className="text-[9px] uppercase tracking-wider text-text-muted w-10 shrink-0">
              Brk
            </span>
            <div className="flex-1 h-2 bg-surface-elevated rounded-full overflow-hidden">
              <div
                className="h-full bg-red-500 rounded-full transition-all duration-100"
                style={{ width: `${data.brake}%` }}
              />
            </div>
            <span className="text-[10px] font-mono w-8 text-right tabular-nums text-text-secondary">
              {data.brake}%
            </span>
          </div>

          {/* RPM */}
          <div className="col-span-3 flex items-center gap-2">
            <span className="text-[9px] uppercase tracking-wider text-text-muted w-10 shrink-0">
              RPM
            </span>
            <div className="flex-1 h-2 bg-surface-elevated rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-100"
                style={{
                  width: `${Math.min(100, (data.rpm / 15000) * 100)}%`,
                  backgroundColor: teamColor,
                }}
              />
            </div>
            <span className="text-[10px] font-mono w-8 text-right tabular-nums text-text-secondary">
              {Math.round(data.rpm / 1000)}k
            </span>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-text-muted text-xs">
          Waiting for telemetry...
        </div>
      )}
    </div>
  );
}
