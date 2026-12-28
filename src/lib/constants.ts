export function getDrsState(drs: number): "off" | "eligible" | "open" {
  if (drs === 10 || drs === 12 || drs === 14) return "open";
  return drs === 8 ? "eligible" : "off";
}

export const COMPOUNDS: Record<string, { letter: string; color: string; ink: string }> = {
  SOFT: { letter: "S", color: "#ef4444", ink: "#15151e" },
  MEDIUM: { letter: "M", color: "#eab308", ink: "#15151e" },
  HARD: { letter: "H", color: "#f5f5f5", ink: "#15151e" },
  INTERMEDIATE: { letter: "I", color: "#22c55e", ink: "#15151e" },
  WET: { letter: "W", color: "#5b9cf6", ink: "#15151e" },
};
export const UNKNOWN_COMPOUND = { letter: "?", color: "#8a8a94", ink: "#15151e" };

export const STATUS = {
  clear: { label: "Track clear", color: "#22c55e" },
  yellow: { label: "Yellow flag", color: "#eab308" },
  vsc: { label: "Virtual safety car", color: "#f59e0b" },
  sc: { label: "Safety car", color: "#f97316" },
  red: { label: "Red flag", color: "#ef4444" },
  finished: { label: "Chequered flag", color: "#f7f4f1" },
} as const;

/** Team colours come from the feed: accept only a plain hex value. */
export const teamColor = (hex: string | null | undefined) =>
  hex && /^[0-9a-f]{6}$/i.test(hex) ? `#${hex}` : "#8a8a94";
