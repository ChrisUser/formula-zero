/** 82.456 -> "1:22.456" */
export function formatLapTime(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "–";
  const ms = Math.round(seconds * 1000);
  const mins = Math.floor(ms / 60_000);
  const secs = ((ms % 60_000) / 1000).toFixed(3);
  return mins > 0 ? `${mins}:${secs.padStart(6, "0")}` : secs;
}

/** 1.234 -> "+1.234", "+1 LAP" -> "+1 LAP" */
export function formatGap(gap: number | string | null | undefined): string {
  if (gap === null || gap === undefined) return "–";
  return typeof gap === "string" ? gap : `+${gap.toFixed(3)}`;
}

export function degreesToCompass(degrees: number): string {
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(degrees / 45) % 8];
}

/** Local wall-clock time, HH:MM:SS. */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB");
}

/** 3725000 -> "1:02:05" */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
  return hours ? `${hours}:${rest}` : rest;
}

export function formatCountdown(ms: number): string {
  const mins = Math.max(0, Math.floor(ms / 60_000));
  const days = Math.floor(mins / 1440);
  const hours = Math.floor(mins / 60) % 24;
  if (days) return `${days}d ${hours}h`;
  return hours ? `${hours}h ${mins % 60}m` : `${mins % 60}m`;
}
