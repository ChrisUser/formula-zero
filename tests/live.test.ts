import { describe, expect, it } from "vitest";
import { emptyRows, LiveSession, merge, mergeRows, parseGap, type Mark } from "@/lib/liveFeed";
import { MarkPositions } from "@/lib/markPositions";
import { applyLapProfile } from "@/lib/trackUtils";

const T0 = Date.UTC(2026, 10, 8, 17);
const at = (s: number) => new Date(T0 + s * 1000).toISOString();

function session() {
  const live = new LiveSession();
  live.init({
    Heartbeat: { Utc: at(-60) },
    SessionInfo: {
      Key: 1, Type: "Race", Name: "Race", StartDate: "2026-11-08T14:00:00", EndDate: "2026-11-08T16:00:00", GmtOffset: "-03:00:00",
      Path: "2026/x/", Meeting: { Key: 2, Name: "Test GP", Country: { Name: "Brazil" }, Circuit: { Key: 14, ShortName: "Test" } },
    },
    DriverList: { "4": { RacingNumber: "4", Tla: "AAA", FullName: "A", TeamName: "T", TeamColour: "FF0000" } },
    TimingData: { Lines: { "4": { Position: "1", NumberOfLaps: 0, Sectors: [{ Segments: [{ Status: 0 }, { Status: 0 }] }, { Segments: [{ Status: 0 }] }, { Segments: [{ Status: 0 }] }] } } },
    LapCount: { TotalLaps: 3 },
  }, at(0));
  live.apply("SessionStatus", { Status: "Started" }, at(0));
  return live;
}
const line = (live: LiveSession, change: object, s: number) => live.apply("TimingData", { Lines: { "4": change } }, at(s));
const finishLap = (live: LiveSession, n: number, time: string | null, s: number) =>
  line(live, { NumberOfLaps: n, ...(time ? { LastLapTime: { Value: time } } : {}) }, s);
const latest = (live: LiveSession) => { const rows = emptyRows(); mergeRows(rows, live.rows(0)); return rows; };

describe("feed updates", () => {
  it("patches lists by index, removes deleted keys and ignores prototype keys", () => {
    expect(merge([{ a: 1 }, { a: 2 }], { "1": { b: 3 }, "2": { a: 4 } })).toEqual([{ a: 1 }, { a: 2, b: 3 }, { a: 4 }]);
    expect(merge({ a: 1, b: 2 }, { _deleted: ["a"], c: 3 })).toEqual({ b: 2, c: 3 });
    merge({}, JSON.parse('{"__proto__":{"polluted":true}}'));
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it("reads every way the feed writes a gap", () => {
    expect(["+8.790", "+1:02.500", "LAP 12", "1L", "+2 LAPS", ""].map(parseGap)).toEqual([8.79, 62.5, 0, "+1 LAP", "+2 LAPS", null]);
  });
});

describe("live session", () => {
  it("describes the session in UTC", () => {
    expect(session().session()).toMatchObject({ session_key: 1, date_start: "2026-11-08T17:00:00.000Z", circuit_key: 14 });
  });
  it("records laps, measuring the first from the start", () => {
    const live = session();
    finishLap(live, 1, null, 90);
    line(live, { Sectors: { "0": { Value: "20.1" } } }, 110);
    finishLap(live, 2, "1:20.500", 170.5);
    const laps = latest(live).laps;
    expect(laps.map((l) => [l.lap_number, l.lap_duration])).toEqual([[1, 90], [2, 80.5], [3, null]]);
    expect(laps[1]).toMatchObject({ duration_sector_1: 20.1, date_start: at(90) });
  });
  it("does not open a lap after the finish", () => {
    const live = session();
    [90, 180, 270].forEach((s, i) => finishLap(live, i + 1, i ? "1:30.000" : null, s));
    expect(latest(live).laps).toHaveLength(3);
  });
  it("never invents laps missed while disconnected", () => {
    const live = session();
    finishLap(live, 1, null, 90);
    live.init({ SessionInfo: { Key: 1, Type: "Race" }, TimingData: { Lines: { "4": { Position: "1", NumberOfLaps: 5 } } } }, at(450));
    finishLap(live, 6, "1:30.000", 540);
    expect(latest(live).laps.map((l) => l.lap_number)).toEqual([1, 2, 6, 7]);
  });
  it("times the pit lane and starts afresh for a new session", () => {
    const live = session();
    line(live, { InPit: true }, 100);
    line(live, { InPit: false, PitOut: true }, 124.5);
    expect(latest(live).pits).toMatchObject([{ lane_duration: 24.5 }]);
    live.apply("SessionInfo", { Key: 9 }, at(9000));
    expect(live.rows(0).pits).toHaveLength(0);
  });
  it("only accepts radio clips from the session's own folder", () => {
    const live = session();
    live.apply("TeamRadio", { Captures: [
      { Utc: at(1), RacingNumber: "4", Path: "TeamRadio/AAA_4.mp3" }, { Utc: at(2), RacingNumber: "4", Path: "../../evil.mp3" },
    ] }, at(3));
    expect(live.rows(0).radios.map((r) => r.recording_url)).toEqual(["https://livetiming.formula1.com/static/2026/x/TeamRadio/AAA_4.mp3"]);
  });
  it("returns only what is new", () => {
    const live = session();
    const seen = live.sequence;
    finishLap(live, 1, null, 90);
    const fresh = live.rows(seen);
    expect(fresh.drivers).toHaveLength(0);
    expect(fresh.laps.map((l) => l.lap_number)).toEqual([1, 2]);
  });
});

describe("positions without GPS", () => {
  const mark = (s: number, lap: number, done: number): Mark => ({ driver_number: 4, date: at(s), lap, done, total: done ? 4 : 1 });
  // Loops at 10%, 50% and 90% of the lap time, not at even distances.
  const lap = (n: number) => [mark((n - 1) * 100, n, 0), mark((n - 1) * 100 + 10, n, 1), mark((n - 1) * 100 + 50, n, 2), mark((n - 1) * 100 + 90, n, 3)];
  const cars = new MarkPositions();
  cars.rebuild([...lap(1), ...lap(2), mark(200, 3, 0), mark(210, 3, 1)]);

  it("learns where the loops are", () => {
    expect(cars.at(4, T0 + 130_000)).toBeCloseTo(0.3, 5);
  });
  it("moves on at normal pace but never past an unreported loop", () => {
    expect(cars.at(4, T0 + 230_000)).toBeCloseTo(0.3, 2);
    expect(cars.at(4, T0 + 400_000)).toBeLessThan(0.5);
  });
  it("applies the circuit profile", () => {
    expect([0, 0.25, 0.5, 1].map((f) => applyLapProfile([0, 0.6, 1], f))).toEqual([0, 0.3, 0.6, 1]);
    expect(applyLapProfile(undefined, 0.4)).toBe(0.4);
  });
});
