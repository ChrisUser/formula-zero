"use client";

import Image from "next/image";
import type { Driver, Position, Interval, Lap, Stint } from "@/types/f1";
import { useUIStore } from "@/stores/uiStore";
import { formatLapTime, formatGap } from "@/lib/formatters";
import { SectorIndicator, getLapTimeColor } from "./SectorIndicator";
import { TireIndicator, PitCountBadge } from "./TireIndicator";

interface DriverRowProps {
  driver: Driver;
  position: Position | undefined;
  interval: Interval | undefined;
  lastLap: Lap | undefined;
  currentStint: Stint | undefined;
  pitCount: number;
  bestOverallLap: number | null;
  personalBestLap: number | null;
  currentLapNumber: number;
}

export function DriverRow({
  driver,
  position,
  interval,
  lastLap,
  currentStint,
  pitCount,
  bestOverallLap,
  personalBestLap,
  currentLapNumber,
}: DriverRowProps) {
  const { selectedDriverNumber, selectDriver, gapMode } = useUIStore();
  const isSelected = selectedDriverNumber === driver.driver_number;
  const teamColor = `#${driver.team_colour}`;

  const gap =
    gapMode === "leader"
      ? interval?.gap_to_leader
      : interval?.interval;

  const lapTimeColor = getLapTimeColor({
    lapTime: lastLap?.lap_duration ?? null,
    bestOverall: bestOverallLap,
    personalBest: personalBestLap,
  });

  const tireAge = currentStint
    ? currentStint.tyre_age_at_start +
      (currentLapNumber - currentStint.lap_start)
    : 0;

  // Swap 1col for 2col in headshot URL for better resolution
  const headshotUrl = driver.headshot_url?.replace("/1col/", "/2col/") || "";

  return (
    <div
      onClick={() =>
        selectDriver(isSelected ? null : driver.driver_number)
      }
      className={`group flex items-center h-11 px-2 gap-1.5 cursor-pointer transition-all duration-150 border-l-[3px] ${
        isSelected
          ? "bg-surface-elevated"
          : "hover:bg-surface-hover"
      }`}
      style={{
        borderLeftColor: teamColor,
        boxShadow: isSelected
          ? `inset 6px 0 16px -6px ${teamColor}`
          : undefined,
      }}
    >
      {/* Position */}
      <span className="w-6 text-center font-mono font-bold text-xs text-text-muted shrink-0">
        {position?.position ?? "?"}
      </span>

      {/* Headshot */}
      <div className="w-7 h-7 rounded-full overflow-hidden bg-surface-elevated shrink-0 relative">
        {headshotUrl ? (
          <Image
            src={headshotUrl}
            alt={driver.name_acronym}
            width={28}
            height={28}
            className="object-cover object-top"
            unoptimized
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-[8px] font-bold"
            style={{ backgroundColor: teamColor, color: "#fff" }}
          >
            {driver.name_acronym.charAt(0)}
          </div>
        )}
      </div>

      {/* Driver info */}
      <div className="flex flex-col min-w-[52px] shrink-0">
        <span className="text-[11px] font-bold leading-tight tracking-wide">
          {driver.name_acronym}
        </span>
        <span className="text-[8px] text-text-muted leading-tight truncate max-w-[52px]">
          {driver.team_name}
        </span>
      </div>

      {/* Tire */}
      <div className="w-12 shrink-0">
        {currentStint ? (
          <TireIndicator compound={currentStint.compound} age={tireAge} />
        ) : null}
      </div>

      {/* Pit count */}
      <div className="w-4 shrink-0 text-center">
        <PitCountBadge count={pitCount} />
      </div>

      {/* Sector indicators */}
      <div className="flex gap-[3px] shrink-0">
        <SectorIndicator segments={lastLap?.segments_sector_1 ?? []} />
        <SectorIndicator segments={lastLap?.segments_sector_2 ?? []} />
        <SectorIndicator segments={lastLap?.segments_sector_3 ?? []} />
      </div>

      {/* Gap */}
      <span className="flex-1 text-right font-mono text-[11px] text-text-secondary tabular-nums">
        {position?.position === 1
          ? "LEADER"
          : formatGap(gap ?? null)}
      </span>

      {/* Lap time */}
      <span
        className="w-[68px] text-right font-mono text-[11px] shrink-0 tabular-nums"
        style={{ color: lapTimeColor }}
      >
        {formatLapTime(lastLap?.lap_duration ?? null)}
      </span>
    </div>
  );
}
