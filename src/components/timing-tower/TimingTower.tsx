"use client";

import { useMemo, useRef, useEffect, useState } from "react";
import { useRaceStore } from "@/stores/raceStore";
import { useUIStore } from "@/stores/uiStore";
import { DriverRow } from "./DriverRow";

const ROW_HEIGHT = 44;

function SkeletonRow({ index }: { index: number }) {
  return (
    <div
      className="flex items-center h-11 px-2 gap-2 animate-pulse"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      <div className="w-6 h-4 bg-surface-elevated rounded" />
      <div className="w-7 h-7 bg-surface-elevated rounded-full" />
      <div className="w-12 h-4 bg-surface-elevated rounded" />
      <div className="flex-1" />
      <div className="w-16 h-3 bg-surface-elevated rounded" />
    </div>
  );
}

export function TimingTower() {
  const { drivers, positions, intervals, laps, stints, pitStops } =
    useRaceStore();
  const { toggleGapMode, gapMode } = useUIStore();

  const prevPositionsRef = useRef<Map<number, number>>(new Map());
  const [changedDrivers, setChangedDrivers] = useState<Set<number>>(
    new Set(),
  );

  const sortedDrivers = useMemo(() => {
    const driverList = Array.from(drivers.values());
    return driverList.sort((a, b) => {
      const posA = positions.get(a.driver_number)?.position ?? 99;
      const posB = positions.get(b.driver_number)?.position ?? 99;
      return posA - posB;
    });
  }, [drivers, positions]);

  useEffect(() => {
    const changed = new Set<number>();
    const prev = prevPositionsRef.current;

    positions.forEach((pos, driverNum) => {
      const prevPos = prev.get(driverNum);
      if (prevPos !== undefined && prevPos !== pos.position) {
        changed.add(driverNum);
      }
    });

    if (changed.size > 0) {
      setChangedDrivers(changed);
      const timeout = setTimeout(() => setChangedDrivers(new Set()), 1000);
      return () => clearTimeout(timeout);
    }

    const newPrev = new Map<number, number>();
    positions.forEach((pos, driverNum) => {
      newPrev.set(driverNum, pos.position);
    });
    prevPositionsRef.current = newPrev;
  }, [positions]);

  const bestOverallLap = useMemo(() => {
    let best: number | null = null;
    laps.forEach((driverLaps) => {
      for (const lap of driverLaps) {
        if (lap.lap_duration && (!best || lap.lap_duration < best)) {
          best = lap.lap_duration;
        }
      }
    });
    return best;
  }, [laps]);

  const personalBests = useMemo(() => {
    const bests = new Map<number, number>();
    laps.forEach((driverLaps, driverNumber) => {
      let best: number | null = null;
      for (const lap of driverLaps) {
        if (lap.lap_duration && (!best || lap.lap_duration < best)) {
          best = lap.lap_duration;
        }
      }
      if (best) bests.set(driverNumber, best);
    });
    return bests;
  }, [laps]);

  const currentLapNumber = useMemo(() => {
    let max = 0;
    laps.forEach((driverLaps) => {
      for (const lap of driverLaps) {
        if (lap.lap_number > max) max = lap.lap_number;
      }
    });
    return max;
  }, [laps]);

  if (drivers.size === 0) {
    return (
      <div className="flex flex-col rounded-lg border border-border bg-surface overflow-hidden h-full">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Timing
          </span>
        </div>
        {Array.from({ length: 20 }).map((_, i) => (
          <SkeletonRow key={i} index={i} />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col rounded-lg border border-border bg-surface overflow-hidden h-full">
      {/* Header row */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-surface-elevated">
        <span className="text-[10px] font-bold uppercase tracking-widest text-text-muted">
          Race Standings
        </span>
        <button
          onClick={toggleGapMode}
          className="text-[10px] uppercase tracking-wider font-bold text-text-muted hover:text-accent transition-colors px-2 py-0.5 rounded bg-surface"
        >
          {gapMode === "leader" ? "Gap" : "Interval"}
        </button>
      </div>

      {/* Column headers */}
      <div className="flex items-center h-6 px-2 gap-1.5 text-[8px] uppercase tracking-wider text-text-muted border-b border-border-subtle">
        <span className="w-6 text-center">Pos</span>
        <span className="w-7" /> {/* headshot */}
        <span className="w-[52px]">Driver</span>
        <span className="w-12">Tyre</span>
        <span className="w-4 text-center">Pit</span>
        <span className="w-[30px]">Sec</span>
        <span className="flex-1 text-right">Gap</span>
        <span className="w-[68px] text-right">Last Lap</span>
      </div>

      {/* Driver rows — scrollable container with explicit content height */}
      <div className="relative flex-1 overflow-y-auto">
        <div style={{ height: sortedDrivers.length * ROW_HEIGHT }}>
        {sortedDrivers.map((driver, index) => {
          const driverLaps = laps.get(driver.driver_number) || [];
          const lastLap =
            driverLaps.length > 0
              ? driverLaps[driverLaps.length - 1]
              : undefined;
          const driverStints = stints.get(driver.driver_number) || [];
          const currentStint =
            driverStints.length > 0
              ? driverStints[driverStints.length - 1]
              : undefined;
          const driverPits = pitStops.get(driver.driver_number) || [];
          const posChanged = changedDrivers.has(driver.driver_number);

          return (
            <div
              key={driver.driver_number}
              className="absolute w-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-in-out"
              style={{
                transform: `translateY(${index * ROW_HEIGHT}px)`,
                height: ROW_HEIGHT,
              }}
            >
              <div
                className={`h-full border-b border-border-subtle ${
                  posChanged ? "animate-[flash_1s_ease-out]" : ""
                }`}
              >
                <DriverRow
                  driver={driver}
                  position={positions.get(driver.driver_number)}
                  interval={intervals.get(driver.driver_number)}
                  lastLap={lastLap}
                  currentStint={currentStint}
                  pitCount={driverPits.length}
                  bestOverallLap={bestOverallLap}
                  personalBestLap={
                    personalBests.get(driver.driver_number) ?? null
                  }
                  currentLapNumber={currentLapNumber}
                />
              </div>
            </div>
          );
        })}
        </div>
      </div>
    </div>
  );
}
