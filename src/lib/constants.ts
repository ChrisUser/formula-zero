// Polling intervals (milliseconds)
export const LOCATION_POLL_MS = 500;
export const POSITION_POLL_MS = 4000;
export const INTERVAL_POLL_MS = 4000;
export const CAR_DATA_POLL_MS = 4000;
export const LAPS_POLL_MS = 4000;
export const WEATHER_POLL_MS = 15000;
export const RACE_CONTROL_POLL_MS = 15000;
export const TEAM_RADIO_POLL_MS = 15000;
export const STINTS_POLL_MS = 15000;

// Mini-sector segment status codes
export const SEGMENT_UNKNOWN = 0;
export const SEGMENT_YELLOW = 2048;
export const SEGMENT_GREEN = 2049;
export const SEGMENT_PURPLE = 2051;
export const SEGMENT_RED = 2064;

// DRS state mappings (community-accepted from FastF1)
export const DRS_OFF = [0, 1] as const;
export const DRS_ELIGIBLE = [8] as const;
export const DRS_ACTIVE = [10, 12, 14] as const;

export function getDrsState(drs: number): "off" | "eligible" | "active" {
  if (DRS_ACTIVE.includes(drs as 10 | 12 | 14)) return "active";
  if (DRS_ELIGIBLE.includes(drs as 8)) return "eligible";
  return "off";
}

// Tire compound colors
export const COMPOUND_COLORS: Record<string, string> = {
  SOFT: "#ef4444",
  MEDIUM: "#eab308",
  HARD: "#f5f5f5",
  INTERMEDIATE: "#22c55e",
  WET: "#3b82f6",
};

// Sector/lap time colors
export const SECTOR_COLORS = {
  best: "#a855f7",
  personal: "#22c55e",
  normal: "#eab308",
  slow: "#ef4444",
} as const;
