import type {
  Driver, Interval, Lap, PitStop, Position, RaceControlMessage, Session,
  SessionResult, Stint, TeamRadio, Weather,
} from "@/types/f1";

export interface SessionData {
  session: Session;
  drivers: Driver[];
  positions: Position[];
  intervals: Interval[];
  laps: Lap[];
  stints: Stint[];
  pits: PitStop[];
  weather: Weather[];
  raceControl: RaceControlMessage[];
  radios: TeamRadio[];
  results: SessionResult[];
  /** Race distance, when known in advance */
  scheduledLaps?: number | null;
}

export type TrackStatus = "clear" | "yellow" | "vsc" | "sc" | "red" | "finished";

export interface StatusSpan {
  status: TrackStatus;
  from: number;
  to: number;
}

export interface DriverSnapshot {
  driver: Driver;
  position: number | null;
  gridPosition: number | null;
  interval: Interval | null;
  /** Completed laps only: nothing from the future leaks into a replay. */
  laps: Lap[];
  lastLap: Lap | null;
  bestLap: Lap | null;
  currentLap: number;
  stints: Stint[];
  tyreAge: number | null;
  pits: PitStop[];
  retired: boolean;
}

export interface Snapshot {
  drivers: DriverSnapshot[];
  leaderLap: number;
  weather: Weather | null;
  raceControl: RaceControlMessage[];
  radios: TeamRadio[];
  status: TrackStatus;
  /** True at the end, when the published result replaces the live order. */
  official: boolean;
  /** Best [sector 1, sector 2, sector 3, lap] in seconds so far. */
  best: [number, number, number, number];
}

interface Series<T> {
  t: number[];
  v: T[];
}

const time = (row: { date: string }) => Date.parse(row.date);

/** Number of entries with t <= at (binary search). */
export function countUntil(t: ArrayLike<number>, at: number): number {
  let lo = 0;
  let hi = t.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function series<T extends { date: string }>(rows: T[]): Series<T> {
  const v = rows.filter((r) => r.date).sort((a, b) => time(a) - time(b));
  return { t: v.map(time), v };
}

function grouped<T extends { driver_number: number }>(rows: T[]): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const row of rows) {
    const list = map.get(row.driver_number);
    if (list) list.push(row);
    else map.set(row.driver_number, [row]);
  }
  return map;
}

function groupedSeries<T extends { driver_number: number; date: string }>(rows: T[]) {
  return new Map([...grouped(rows)].map(([driver, list]) => [driver, series(list)]));
}

const last = <T>(s: Series<T> | undefined, at: number): T | null =>
  s ? (s.v[countUntil(s.t, at) - 1] ?? null) : null;

const until = <T>(s: Series<T>, at: number): T[] => s.v.slice(0, countUntil(s.t, at));

export interface TimedLap {
  lap: Lap;
  start: number;
  end: number;
}

/** Laps with a start and an end; a missing duration ends where the next lap starts. */
export function timeLaps(laps: Lap[]): TimedLap[] {
  const sorted = laps.filter((l) => l.date_start).sort((a, b) => a.lap_number - b.lap_number);
  return sorted.map((lap, i) => {
    const start = Date.parse(lap.date_start);
    const next = sorted[i + 1] ? Date.parse(sorted[i + 1].date_start) : Infinity;
    return { lap, start, end: lap.lap_duration ? start + lap.lap_duration * 1000 : next };
  });
}

/** Turn race-control messages into contiguous track-status spans. */
export function statusSpans(messages: RaceControlMessage[], start: number, end: number): StatusSpan[] {
  const spans: StatusSpan[] = [];
  const yellow = new Set<number>();
  let global: TrackStatus = "clear";
  let current: StatusSpan = { status: "clear", from: start, to: end };

  for (const m of [...messages].sort((a, b) => time(a) - time(b))) {
    const at = Math.max(start, time(m));
    const text = (m.message ?? "").toUpperCase();
    const trackWide = m.scope !== "Sector" && m.scope !== "Driver";
    if (global === "finished") break;

    if (m.flag === "RED") global = "red";
    else if (m.flag === "CHEQUERED") global = "finished";
    else if (/^(VSC|VIRTUAL SAFETY CAR) DEPLOYED/.test(text)) global = "vsc";
    else if (/^(VSC|VIRTUAL SAFETY CAR) ENDING/.test(text)) global = "clear";
    else if (/^SAFETY CAR DEPLOYED/.test(text)) global = "sc";
    else if ((m.flag === "CLEAR" || m.flag === "GREEN") && trackWide) {
      global = "clear";
      yellow.clear();
    } else if (text === "SESSION RESUMED" || text === "TRACK CLEAR") global = "clear";
    else if (m.flag === "YELLOW" || m.flag === "DOUBLE YELLOW") yellow.add(m.sector ?? 0);
    else if (m.flag === "CLEAR") yellow.delete(m.sector ?? 0);
    else continue;

    const status = global === "clear" && yellow.size > 0 ? "yellow" : global;
    if (status === current.status) continue;
    if (at > current.from) spans.push({ ...current, to: at });
    current = { status, from: at, to: end };
  }
  spans.push(current);
  return spans;
}

export const isRaceSession = (session: Session) => session.session_type === "Race";

export class Timeline {
  readonly isRace: boolean;
  start = 0;
  end = 0;
  totalLaps = 0;
  laps = new Map<number, TimedLap[]>();
  spans: StatusSpan[] = [];
  /** Moment the race leader starts each lap: index 0 is lap 1. */
  lapStarts: number[] = [];

  private positions = new Map<number, Series<Position>>();
  private intervals = new Map<number, Series<Interval>>();
  private weather: Series<Weather> = { t: [], v: [] };
  private raceControl: Series<RaceControlMessage> = { t: [], v: [] };
  private radios: Series<TeamRadio> = { t: [], v: [] };
  private stints = new Map<number, Stint[]>();
  private pits = new Map<number, Series<PitStop>>();
  private results = new Map<number, SessionResult>();
  private lapViews = new Map<number, Lap[]>();

  constructor(readonly data: SessionData) {
    this.isRace = isRaceSession(data.session);
    this.rebuild();
  }

  /** Re-index after `data` changed (live updates). */
  rebuild() {
    const d = this.data;
    this.positions = groupedSeries(d.positions);
    this.intervals = groupedSeries(d.intervals);
    this.weather = series(d.weather);
    this.raceControl = series(d.raceControl);
    this.radios = series(d.radios);
    this.pits = groupedSeries(d.pits);
    this.results = new Map(d.results.map((r) => [r.driver_number, r]));
    this.stints = new Map(
      [...grouped(d.stints)].map(([k, v]) => [k, v.sort((a, b) => a.stint_number - b.stint_number)]),
    );
    this.laps = new Map([...grouped(d.laps)].map(([k, v]) => [k, timeLaps(v)]));
    this.lapViews.clear();

    let firstLap = Infinity;
    let lastLap = 0;
    this.totalLaps = 0;
    const lapStarts: number[] = [];
    this.laps.forEach((laps) => {
      for (const { lap, start, end } of laps) {
        firstLap = Math.min(firstLap, start);
        lastLap = Math.max(lastLap, Number.isFinite(end) ? end : start);
        this.totalLaps = Math.max(this.totalLaps, lap.lap_number);
        const i = lap.lap_number - 1;
        lapStarts[i] = Math.min(lapStarts[i] ?? Infinity, start);
      }
    });
    if (d.scheduledLaps) this.totalLaps = d.scheduledLaps;
    this.lapStarts = this.isRace ? Array.from(lapStarts, (t) => t ?? NaN) : [];

    const scheduled = Date.parse(d.session.date_start);
    const started = d.raceControl.find((m) => m.message?.toUpperCase() === "SESSION STARTED");
    // Position data starts an hour early: begin 10 s before lights out instead.
    this.start = this.isRace && Number.isFinite(firstLap)
      ? firstLap - 10_000
      : started ? time(started) : scheduled;
    this.end = Math.max(lastLap + 30_000, this.start + 60_000);
    this.spans = statusSpans(d.raceControl, this.start, this.end);
  }

  private completedLaps(driver: number, at: number): Lap[] {
    const all = this.laps.get(driver) ?? [];
    let n = 0;
    while (n < all.length && all[n].end <= at) n++;
    const cached = this.lapViews.get(driver);
    if (cached?.length === n) return cached;
    const view = all.slice(0, n).map((l) => l.lap);
    this.lapViews.set(driver, view);
    return view;
  }

  /** The lap a driver is on at `at`, or null before the start / after the flag. */
  activeLap(driver: number, at: number): TimedLap | null {
    const laps = this.laps.get(driver) ?? [];
    for (let i = laps.length - 1; i >= 0; i--) {
      if (laps[i].start <= at) return at < laps[i].end ? laps[i] : null;
    }
    return null;
  }

  private isRetired(driver: number, at: number): boolean {
    const result = this.results.get(driver);
    if (!result?.dnf && !result?.dns) return false;
    if (result.dns) return true;
    const tail = this.laps.get(driver)?.at(-1);
    if (!tail) return at > this.start + 60_000;
    // An unfinished lap has no end time: allow it two minutes.
    return at > (Number.isFinite(tail.end) ? tail.end : tail.start + 120_000);
  }

  snapshot(at: number): Snapshot {
    const best: Snapshot["best"] = [Infinity, Infinity, Infinity, Infinity];
    let leaderLap = 0;
    // The live order ignores post-race penalties; the published result does not.
    const official = at >= this.end && this.data.results.some((r) => r.position === 1);

    const drivers = this.data.drivers.map((driver): DriverSnapshot => {
      const n = driver.driver_number;
      const laps = this.completedLaps(n, at);
      let bestLap: Lap | null = null;
      for (const lap of laps) {
        const times = [lap.duration_sector_1, lap.duration_sector_2, lap.duration_sector_3, lap.lap_duration];
        times.forEach((value, i) => {
          if (value && value < best[i]) best[i] = value;
        });
        if (lap.lap_duration && lap.lap_duration < (bestLap?.lap_duration ?? Infinity)) bestLap = lap;
      }
      const active = this.activeLap(n, at);
      const currentLap = active?.lap.lap_number ?? laps.at(-1)?.lap_number ?? 0;
      leaderLap = Math.max(leaderLap, currentLap);

      const stints = (this.stints.get(n) ?? [])
        .filter((s) => s.lap_start <= Math.max(1, currentLap))
        .map((s) => ({ ...s, lap_end: Math.min(s.lap_end ?? currentLap, currentLap) }));
      const stint = stints.at(-1);
      const track = this.positions.get(n);
      const result = official ? this.results.get(n) : undefined;
      const interval = last(this.intervals.get(n), at);
      const officialGap = result?.gap_to_leader;

      return {
        driver,
        position: result ? result.position : (last(track, at)?.position ?? null),
        gridPosition: this.isRace ? (last(track, this.start)?.position ?? null) : null,
        interval: interval && this.isRace && (typeof officialGap === "number" || typeof officialGap === "string")
          ? { ...interval, gap_to_leader: officialGap }
          : interval,
        laps,
        lastLap: laps.at(-1) ?? null,
        bestLap,
        currentLap,
        stints,
        tyreAge: stint
          ? stint.tyre_age_at_start + laps.filter((l) => l.lap_number >= stint.lap_start).length
          : null,
        pits: until(this.pits.get(n) ?? { t: [], v: [] }, at),
        retired: this.isRetired(n, at),
      };
    });

    drivers.sort(
      (a, b) =>
        Number(a.retired) - Number(b.retired) || (a.position ?? 99) - (b.position ?? 99),
    );

    if (official && this.isRace) {
      drivers.forEach((d, i) => {
        const [gap, ahead] = [d.interval?.gap_to_leader, drivers[i - 1]?.interval?.gap_to_leader];
        if (!d.interval) return;
        d.interval = {
          ...d.interval,
          interval: typeof gap === "number" && typeof ahead === "number" ? gap - ahead : (gap ?? null),
        };
      });
    }

    return {
      drivers,
      official,
      leaderLap,
      best,
      weather: last(this.weather, at),
      raceControl: until(this.raceControl, at),
      radios: until(this.radios, at),
      status: this.spans.findLast((s) => s.from <= at)?.status ?? "clear",
    };
  }
}
