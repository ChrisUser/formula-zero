import type { CarData, CarLocation } from "@/types/f1";

/** driver number -> flat [epochMs, x, y, ...] */
export type CompactLocations = Record<string, number[]>;
/** flat [epochMs, speed, rpm, gear, throttle, brake, drs(-1 = not reported), ...] */
export type CompactCarData = number[];

export const CAR_STRIDE = 7;

export function compactLocations(rows: CarLocation[]): CompactLocations {
  const out: CompactLocations = {};
  for (const row of rows) {
    // (0,0) is what the feed sends when a car has no GPS fix.
    if (!row.x && !row.y) continue;
    (out[row.driver_number] ??= []).push(Date.parse(row.date), row.x, row.y);
  }
  return out;
}

export function compactCarData(rows: CarData[]): CompactCarData {
  return rows.flatMap((r) => [
    Date.parse(r.date), r.speed, r.rpm, r.n_gear,
    // The feed occasionally reports 104 for "no reading".
    Math.min(100, r.throttle), Math.min(100, r.brake), r.drs ?? -1,
  ]);
}
