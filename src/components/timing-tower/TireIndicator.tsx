"use client";

import { COMPOUND_COLORS } from "@/lib/constants";

interface TireIndicatorProps {
  compound: string;
  age: number;
}

const COMPOUND_LETTERS: Record<string, string> = {
  SOFT: "S",
  MEDIUM: "M",
  HARD: "H",
  INTERMEDIATE: "I",
  WET: "W",
};

const DARK_TEXT_COMPOUNDS = new Set(["MEDIUM", "HARD", "INTERMEDIATE"]);

export function TireIndicator({ compound, age }: TireIndicatorProps) {
  const color = COMPOUND_COLORS[compound] || "#888";
  const letter = COMPOUND_LETTERS[compound] || "?";
  const textColor = DARK_TEXT_COMPOUNDS.has(compound) ? "#000" : "#fff";

  return (
    <div className="flex items-center gap-1">
      <span
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-bold leading-none"
        style={{ backgroundColor: color, color: textColor }}
      >
        {letter}
      </span>
      <span className="text-[10px] text-text-secondary font-mono">
        {age}L
      </span>
    </div>
  );
}

interface PitCountBadgeProps {
  count: number;
}

export function PitCountBadge({ count }: PitCountBadgeProps) {
  if (count === 0) return null;
  return (
    <span className="text-[10px] text-text-secondary font-mono">
      {count}s
    </span>
  );
}
