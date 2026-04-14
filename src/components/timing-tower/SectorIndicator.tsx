"use client";

import {
  SEGMENT_GREEN,
  SEGMENT_PURPLE,
  SEGMENT_RED,
  SEGMENT_YELLOW,
  SECTOR_COLORS,
} from "@/lib/constants";

function getSegmentColor(code: number): string {
  switch (code) {
    case SEGMENT_PURPLE:
      return SECTOR_COLORS.best;
    case SEGMENT_GREEN:
      return SECTOR_COLORS.personal;
    case SEGMENT_YELLOW:
      return SECTOR_COLORS.normal;
    case SEGMENT_RED:
      return SECTOR_COLORS.slow;
    default:
      return "#555";
  }
}

interface SectorIndicatorProps {
  segments: number[];
}

export function SectorIndicator({ segments }: SectorIndicatorProps) {
  if (!segments || segments.length === 0) {
    return <span className="inline-flex gap-0.5"><span className="w-2 h-2 rounded-full bg-[#333]" /></span>;
  }

  // Use the "best" segment code to determine overall sector color
  const bestCode = segments.reduce((best, code) => {
    const priority = [SEGMENT_PURPLE, SEGMENT_GREEN, SEGMENT_YELLOW, SEGMENT_RED, 0];
    return priority.indexOf(code) < priority.indexOf(best) ? code : best;
  }, segments[0]);

  return (
    <span
      className="inline-block w-2 h-2 rounded-full"
      style={{ backgroundColor: getSegmentColor(bestCode) }}
    />
  );
}

interface LapTimeColorProps {
  lapTime: number | null;
  bestOverall: number | null;
  personalBest: number | null;
}

export function getLapTimeColor({
  lapTime,
  bestOverall,
  personalBest,
}: LapTimeColorProps): string {
  if (!lapTime) return SECTOR_COLORS.normal;
  if (bestOverall && lapTime <= bestOverall) return SECTOR_COLORS.best;
  if (personalBest && lapTime <= personalBest) return SECTOR_COLORS.personal;
  return SECTOR_COLORS.normal;
}
