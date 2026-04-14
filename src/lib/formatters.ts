/**
 * Convert lap duration in seconds to display format.
 * Example: 82.456 -> "1:22.456"
 */
export function formatLapTime(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return "--:--.---";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const secsStr = secs.toFixed(3).padStart(6, "0");
  return mins > 0 ? `${mins}:${secsStr}` : secsStr;
}

/**
 * Format gap to leader or interval.
 * Examples: 1.234 -> "+1.234", null -> "--", "1 LAP" stays as is
 */
export function formatGap(gap: number | string | null): string {
  if (gap === null || gap === undefined) return "--";
  if (typeof gap === "string") return gap;
  if (gap === 0) return "INT";
  return `+${gap.toFixed(3)}`;
}

/**
 * Convert wind direction in degrees to compass direction.
 */
export function degreesToCompass(degrees: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round(degrees / 45) % 8;
  return dirs[index];
}

/**
 * Format time as HH:MM:SS.
 */
export function formatTime(isoDate: string): string {
  const d = new Date(isoDate);
  return d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}
