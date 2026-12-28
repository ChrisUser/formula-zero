import { describe, expect, it } from "vitest";
import { compactCarData, compactLocations } from "@/lib/compact";
import { BadRequest, validateQuery, validateRange } from "@/lib/server/validate";
import { countUntil, statusSpans, timeLaps, Timeline, type SessionData } from "@/lib/timeline";
import { createRotator } from "@/lib/trackUtils";
import type { Driver, Lap, RaceControlMessage, Session } from "@/types/f1";

const T0 = Date.UTC(2026, 11, 6, 13);
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();
const lap = (driver_number: number, lap_number: number, start: number, duration: number | null) =>
  ({
    driver_number, lap_number, date_start: iso(start), lap_duration: duration,
    duration_sector_1: 30, duration_sector_2: 30, duration_sector_3: 30,
  }) as Lap;
const msg = (s: number, message: string, extra: Partial<RaceControlMessage> = {}) =>
  ({ date: iso(s), message, flag: null, scope: null, sector: null, category: "Other", ...extra }) as RaceControlMessage;

function race(): SessionData {
  return {
    session: { session_type: "Race", date_start: iso(0) } as Session,
    drivers: [{ driver_number: 1 }, { driver_number: 2 }] as Driver[],
    positions: [
      { driver_number: 1, position: 1, date: iso(-3600) },
      { driver_number: 2, position: 2, date: iso(-3600) },
      { driver_number: 2, position: 1, date: iso(150) },
      { driver_number: 1, position: 2, date: iso(150) },
    ],
    intervals: [],
    laps: [lap(1, 1, 0, 90), lap(1, 2, 90, 95), lap(2, 1, 0, 91), lap(2, 2, 91, 89), lap(2, 3, 180, 90)],
    stints: [
      { driver_number: 2, stint_number: 1, lap_start: 1, lap_end: 1, compound: "SOFT", tyre_age_at_start: 3 },
      { driver_number: 2, stint_number: 2, lap_start: 2, lap_end: 3, compound: "HARD", tyre_age_at_start: 0 },
    ],
    pits: [{ driver_number: 2, lap_number: 1, date: iso(92), lane_duration: 22, stop_duration: 2.5 }],
    weather: [], raceControl: [], radios: [],
    results: [
      { driver_number: 1, dnf: true, dns: false, dsq: false, position: null, number_of_laps: 2 },
      { driver_number: 2, dnf: false, dns: false, dsq: false, position: 1, number_of_laps: 3 },
    ],
  };
}

describe("query allowlist", () => {
  it("canonicalises valid queries and keeps the date operator in the key", () => {
    const q = validateQuery(new URLSearchParams({ session_key: "1", "date>": "2026-12-06T13:30:00Z" }));
    expect(q).toBe("date%3E=2026-12-06T13%3A30%3A00Z&session_key=1");
  });
  it.each([
    "session_key=1&foo=1", "session_key=latest", "session_key=1&session_key=2", "date%3E=2026-12-06T13:30:00",
    "session_key=1%26x%3D2", "constructor=1&session_key=1", "",
  ])("rejects %s", (q) => expect(() => validateQuery(new URLSearchParams(q))).toThrow(BadRequest));
  it("bounds telemetry windows", () => {
    const p = (to: number) => new URLSearchParams({ session_key: "1", from: `${T0 - 1e9}`, to: `${T0 - 1e9 + to}` });
    expect(validateRange(p(120_000), false).to).toBeGreaterThan(0);
    expect(() => validateRange(p(120_001), false)).toThrow(BadRequest);
    expect(() => validateRange(p(1000), true)).toThrow(BadRequest);
  });
});

describe("timeline", () => {
  it("counts entries up to a moment", () => {
    expect([0, 1, 2, 9].map((at) => countUntil([1, 2, 2, 5], at))).toEqual([0, 1, 3, 4]);
  });
  it("ends a lap without duration where the next one starts", () => {
    const laps = timeLaps([lap(1, 2, 100, null), lap(1, 1, 0, null)]);
    expect(laps[0].end).toBe(T0 + 100_000);
    expect(laps[1].end).toBe(Infinity);
  });
  it("never shows the future", () => {
    const s = new Timeline(race()).snapshot(T0 + 60_000);
    const second = s.drivers.find((d) => d.driver.driver_number === 2)!;
    expect(second.laps).toHaveLength(0);
    expect(second.pits).toHaveLength(0);
    expect(second.stints.map((x) => x.compound)).toEqual(["SOFT"]);
    expect(second.tyreAge).toBe(3);
    expect(s.leaderLap).toBe(1);
  });
  it("tracks order, places gained, tyres and retirements", () => {
    const s = new Timeline(race()).snapshot(T0 + 275_000);
    expect(s.drivers.map((d) => d.driver.driver_number)).toEqual([2, 1]);
    expect(s.drivers[0]).toMatchObject({ position: 1, gridPosition: 2, tyreAge: 2, retired: false });
    expect(s.drivers[0].bestLap?.lap_number).toBe(2);
    expect(s.drivers[1].retired).toBe(true);
    expect(s.best[3]).toBe(89);
  });
});

it("shows the published result at the end, not the live order", () => {
  const data = race();
  data.intervals = [1, 2].map((driver_number) => ({ driver_number, gap_to_leader: 0, interval: 0, date: iso(200) }));
  data.results = [
    { driver_number: 1, dnf: false, dns: false, dsq: false, position: 1, number_of_laps: 2, gap_to_leader: 0 },
    { driver_number: 2, dnf: false, dns: false, dsq: false, position: 2, number_of_laps: 3, gap_to_leader: 4.5 },
  ];
  const timeline = new Timeline(data);
  expect(timeline.snapshot(timeline.end - 1).drivers[0].driver.driver_number).toBe(2);
  const end = timeline.snapshot(timeline.end);
  expect(end.official).toBe(true);
  expect(end.drivers.map((d) => [d.driver.driver_number, d.interval?.interval])).toEqual([[1, 0], [2, 4.5]]);
});

describe("track status", () => {
  it("follows flags and safety cars", () => {
    const spans = statusSpans([
      msg(10, "YELLOW IN TRACK SECTOR 4", { flag: "YELLOW", scope: "Sector", sector: 4 }),
      msg(20, "CLEAR IN TRACK SECTOR 4", { flag: "CLEAR", scope: "Sector", sector: 4 }),
      msg(30, "SAFETY CAR DEPLOYED"),
      msg(35, "CLEAR IN TRACK SECTOR 9", { flag: "CLEAR", scope: "Sector", sector: 9 }),
      msg(40, "SAFETY CAR IN THIS LAP"),
      msg(50, "TRACK CLEAR", { flag: "CLEAR", scope: "Track" }),
      msg(60, "VSC DEPLOYED"), msg(70, "VSC ENDING"),
      msg(80, "CHEQUERED FLAG", { flag: "CHEQUERED", scope: "Track" }),
    ], T0, T0 + 100_000);
    expect(spans.map((s) => [s.status, (s.from - T0) / 1000])).toEqual([
      ["clear", 0], ["yellow", 10], ["clear", 20], ["sc", 30], ["clear", 50], ["vsc", 60], ["clear", 70], ["finished", 80],
    ]);
  });
});

describe("telemetry compaction", () => {
  it("drops missing GPS fixes and keeps absent DRS distinguishable", () => {
    const base = { date: iso(0), z: 0, driver_number: 1 };
    expect(compactLocations([{ ...base, x: 0, y: 0 }, { ...base, x: 5, y: 6 }])).toEqual({ 1: [T0, 5, 6] });
    expect(compactCarData([
      { date: iso(0), driver_number: 1, speed: 300, rpm: 11000, n_gear: 8, throttle: 104, brake: 0, drs: null },
    ])).toEqual([T0, 300, 11000, 8, 100, 0, -1]);
  });
});

it("rotates around the circuit's centre, preserving distances", () => {
  const rotate = createRotator([0, 10], [0, 0], 37);
  const [a, b] = [rotate({ x: 0, y: 0 }), rotate({ x: 10, y: 0 })];
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(10);
});
