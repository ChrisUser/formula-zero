import type {
  Driver, Interval, Lap, PitStop, Position, RaceControlMessage, Session, SessionResult,
  Stint, TeamRadio, Weather,
} from "@/types/f1";

/**
 * Turns Formula 1's public live-timing messages into the row shapes the rest of
 * the app uses. The feed sends a full state on connection, then partial updates.
 */

export const TOPICS = [
  "Heartbeat", "SessionInfo", "SessionStatus", "SessionData", "DriverList", "TimingData",
  "TimingAppData", "LapCount", "WeatherData", "RaceControlMessages", "TeamRadio",
] as const;

/** A car crossing a timing loop: `done` of `total` mini-sectors of `lap` completed. */
export interface Mark {
  driver_number: number;
  date: string;
  lap: number;
  done: number;
  total: number;
}

export interface LiveRows {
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
  marks: Mark[];
}

type Json = Record<string, unknown>;
type Logged<T> = { seq: number; row: T };

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);
const MAX_LIST = 2_000;

/** Apply a partial update: numeric keys patch lists, `_deleted` removes keys. */
export function merge(base: unknown, delta: unknown): unknown {
  if (!isObject(delta)) return delta;
  if (Array.isArray(base)) {
    for (const [key, value] of Object.entries(delta)) {
      const i = Number(key);
      if (Number.isInteger(i) && i >= 0 && i < MAX_LIST) base[i] = merge(base[i], value);
    }
    return base;
  }
  const target: Json = isObject(base) ? base : {};
  for (const [key, value] of Object.entries(delta)) {
    if (UNSAFE.has(key)) continue;
    if (key === "_deleted") {
      if (Array.isArray(value)) for (const k of value) delete target[String(k)];
    } else target[key] = merge(target[key], value);
  }
  return target;
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : isObject(v) ? Object.values(v) : []);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() === "" ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};
const text = (v: unknown) => (typeof v === "string" ? v : "");
const get = (v: unknown, key: string): unknown => (isObject(v) ? v[key] : undefined);

/** "2026-12-06T13:03:31.4361234" -> ISO with a zone, which `Date.parse` agrees on everywhere. */
function iso(utc: unknown): string | null {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?/.exec(text(utc));
  return m ? `${m[1]}${(m[2] ?? ".000").slice(0, 4).padEnd(4, "0")}Z` : null;
}

/** "1:28.575" or "28.575" -> seconds */
export function parseSeconds(value: unknown): number | null {
  const m = /^(?:(\d+):)?(\d+\.\d+)$/.exec(text(value));
  return m ? Math.round((Number(m[1] ?? 0) * 60 + Number(m[2])) * 1000) / 1000 : null;
}

/** "+8.790" -> 8.79, "1L" -> "+1 LAP", "LAP 12" (the leader) -> 0 */
export function parseGap(value: unknown): number | string | null {
  const v = text(value).trim();
  if (!v) return null;
  if (/^LAP /i.test(v)) return 0;
  const laps = /^\+?(\d+) ?L(?:APS?)?$/i.exec(v);
  if (laps) return `+${laps[1]} LAP${laps[1] === "1" ? "" : "S"}`;
  return parseSeconds(v.replace("+", ""));
}

interface CarProgress {
  /** Laps completed so far */
  laps: number;
  lapStart: string | null;
  done: number;
  sectors: (number | null)[];
  trap: number | null;
  pitEntry: string | null;
}

export class LiveSession {
  private state: Json = {};
  private seq = 0;
  private cars = new Map<number, CarProgress>();
  private log: { [K in keyof LiveRows]: Logged<LiveRows[K][number]>[] } = {
    drivers: [], positions: [], intervals: [], laps: [], stints: [], pits: [], weather: [],
    raceControl: [], radios: [], results: [], marks: [],
  };
  private lastValues = new Map<string, string>();
  private startedAt: string | null = null;
  updatedAt = 0;

  get sequence() { return this.seq; }
  get totalLaps() { return num(get(this.state.LapCount, "TotalLaps")); }
  get status() { return text(get(this.state.SessionStatus, "Status")); }
  get info() { return this.state.SessionInfo; }
  get key() { return num(get(this.info, "Key")); }

  /** The session described in the same terms as the OpenF1 calendar. */
  session(): Session | null {
    const info = this.info;
    const meeting = get(info, "Meeting");
    const key = this.key;
    const offset = /^(-?)(\d{2}):(\d{2})/.exec(text(get(info, "GmtOffset")));
    const local = (value: unknown) => Date.parse(`${text(value)}Z`);
    const start = local(get(info, "StartDate"));
    const end = local(get(info, "EndDate"));
    if (!key || !offset || !Number.isFinite(start) || !Number.isFinite(end)) return null;
    const shift = (offset[1] ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3])) * 60_000;
    const circuit = get(meeting, "Circuit");
    return {
      session_key: key,
      session_name: text(get(info, "Name")),
      session_type: text(get(info, "Type")),
      date_start: new Date(start - shift).toISOString(),
      date_end: new Date(end - shift).toISOString(),
      circuit_key: num(get(circuit, "Key")) ?? 0,
      circuit_short_name: text(get(circuit, "ShortName")),
      country_name: text(get(get(meeting, "Country"), "Name")),
      meeting_key: num(get(meeting, "Key")) ?? 0,
      year: new Date(start).getUTCFullYear(),
    };
  }

  get meetingName() { return text(get(get(this.info, "Meeting"), "Name")); }

  /** Full state received on (re)connection. */
  init(state: unknown, now: string) {
    if (!isObject(state)) return;
    const key = num(get(state.SessionInfo, "Key"));
    if (this.key !== null && key !== this.key) this.clear();
    // The state may be older than the connection: date it by the feed's own clock.
    const at = iso(get(state.Heartbeat, "Utc")) ?? now;
    for (const topic of TOPICS) if (state[topic] !== undefined) this.apply(topic, state[topic], at, true);
  }

  private clear() {
    this.state = {};
    this.cars.clear();
    this.lastValues.clear();
    this.startedAt = null;
    for (const key of Object.keys(this.log) as (keyof LiveRows)[]) this.log[key] = [];
  }

  apply(topic: string, delta: unknown, utc: string, full = false) {
    if (!(TOPICS as readonly string[]).includes(topic)) return;
    const at = iso(utc) ?? new Date().toISOString();
    if (topic === "SessionInfo") {
      const key = num(get(delta, "Key"));
      if (key && this.key && key !== this.key) this.clear();
    }
    // Clone: a full state must not share objects with the socket's payload.
    this.state[topic] = merge(full ? undefined : this.state[topic], structuredClone(delta));
    this.updatedAt = Date.now();

    switch (topic) {
      case "DriverList": return this.onDrivers();
      case "TimingData": return this.onTiming(delta, at, full);
      case "TimingAppData": return this.onStints(delta);
      case "WeatherData": return this.onWeather(at);
      case "RaceControlMessages": return this.onRaceControl();
      case "TeamRadio": return this.onRadio();
      case "SessionStatus": return full ? undefined : this.onStatus(this.status, at);
      case "SessionData":
        for (const s of list(get(this.state.SessionData, "StatusSeries"))) {
          const when = iso(get(s, "Utc"));
          if (when && text(get(s, "SessionStatus"))) this.onStatus(text(get(s, "SessionStatus")), when);
        }
    }
  }

  /** Append a row unless an identical one is already the latest for `id`. */
  private push<K extends keyof LiveRows>(kind: K, id: string, row: LiveRows[K][number], fingerprint = JSON.stringify(row)) {
    const key = `${kind}|${id}`;
    if (this.lastValues.get(key) === fingerprint) return;
    this.lastValues.set(key, fingerprint);
    (this.log[kind] as Logged<LiveRows[K][number]>[]).push({ seq: ++this.seq, row });
  }

  private onStatus(status: string, at: string) {
    const message = { Started: "SESSION STARTED", Aborted: "SESSION ABORTED", Finished: "SESSION FINISHED" }[status];
    if (!message) return;
    const resumed = status === "Started" && this.startedAt !== null && this.startedAt !== at;
    if (status === "Started") this.startedAt ??= at;
    const base = { category: "SessionStatus", flag: null, scope: null, sector: null, driver_number: null, lap_number: null };
    this.push("raceControl", `status|${status}|${at.slice(0, 19)}`, { ...base, message: resumed ? "SESSION RESUMED" : message, date: at });
    if (status === "Started") {
      this.cars.forEach((car, driver) => {
        if (car.laps === 0) this.openLap(driver, car, at);
      });
    }
  }

  private onDrivers() {
    const s = this.session();
    for (const d of list(this.state.DriverList)) {
      const n = num(get(d, "RacingNumber"));
      if (!n || !text(get(d, "Tla"))) continue;
      this.push("drivers", String(n), {
        meeting_key: s?.meeting_key ?? 0, session_key: s?.session_key ?? 0, driver_number: n,
        broadcast_name: text(get(d, "BroadcastName")), full_name: text(get(d, "FullName")),
        name_acronym: text(get(d, "Tla")), team_name: text(get(d, "TeamName")),
        team_colour: text(get(d, "TeamColour")), headshot_url: text(get(d, "HeadshotUrl")),
        first_name: text(get(d, "FirstName")), last_name: text(get(d, "LastName")), country_code: null,
      });
    }
  }

  private onTiming(delta: unknown, at: string, full: boolean) {
    const lines = get(delta, "Lines");
    if (!isObject(lines)) return;
    for (const [number, change] of Object.entries(lines)) {
      const n = num(number);
      const line = get(get(this.state.TimingData, "Lines"), number);
      if (!n || !isObject(change)) continue;

      const position = num(get(line, "Position"));
      if (position && change.Position !== undefined) {
        this.push("positions", String(n), { driver_number: n, position, date: at }, String(position));
      }
      if (change.GapToLeader !== undefined || change.IntervalToPositionAhead !== undefined) {
        const gap = parseGap(get(line, "GapToLeader"));
        const interval = parseGap(get(get(line, "IntervalToPositionAhead"), "Value"));
        if (gap !== null || interval !== null) {
          this.push("intervals", String(n), { driver_number: n, gap_to_leader: gap, interval, date: at }, `${gap}|${interval}`);
        }
      }
      if (change.Retired !== undefined || change.Stopped !== undefined) {
        const dnf = get(line, "Retired") === true || (this.isRace && get(line, "Stopped") === true);
        this.push("results", String(n), {
          position: null, driver_number: n, number_of_laps: num(get(line, "NumberOfLaps")), dnf, dns: false, dsq: false,
        }, String(dnf));
      }
      this.onCar(n, change, line, at, full);
    }
  }

  private get underway() {
    return this.startedAt !== null || ["Started", "Aborted", "Finished"].includes(this.status);
  }

  /** After the flag the next crossing ends a driver's session. */
  private get flagged() {
    return this.status === "Finished" ||
      list(get(this.state.RaceControlMessages, "Messages")).some((m) => get(m, "Flag") === "CHEQUERED");
  }

  private get isRace() { return text(get(this.info, "Type")) === "Race"; }

  private onCar(n: number, change: Json, line: unknown, at: string, full: boolean) {
    let car = this.cars.get(n);
    if (!car) {
      car = { laps: num(get(line, "NumberOfLaps")) ?? 0, lapStart: null, done: 0, sectors: [null, null, null], trap: null, pitEntry: null };
      this.cars.set(n, car);
      if (this.startedAt && car.laps === 0) this.openLap(n, car, this.startedAt);
    }

    // Sector times of the lap being driven; a blank value means "reset".
    for (const [key, sector] of Object.entries(isObject(change.Sectors) ? change.Sectors : {})) {
      const i = Number(key);
      if (i >= 0 && i < 3 && get(sector, "Value") !== undefined) car.sectors[i] = parseSeconds(get(sector, "Value"));
    }
    car.trap = num(get(get(get(line, "Speeds"), "ST"), "Value")) ?? car.trap;

    const laps = num(get(line, "NumberOfLaps")) ?? 0;
    const lapTime = full ? null : parseSeconds(get(change.LastLapTime, "Value"));
    if (laps > car.laps && !full) {
      this.closeLap(n, car, laps, lapTime, at);
    } else if (lapTime !== null && laps > 0) {
      // The time sometimes follows the lap count by a few milliseconds.
      const known = this.log.laps.findLast((l) => l.row.driver_number === n && l.row.lap_number === laps);
      if (known && known.row.lap_duration === null) this.push("laps", `${n}|${laps}`, { ...known.row, lap_duration: lapTime });
    } else if (full && laps !== car.laps) {
      // Reconnected after missing laps: carry on without inventing them.
      Object.assign(car, { laps, lapStart: null, done: 0, sectors: [null, null, null] });
    }

    this.onSegments(n, car, change, line, at, full);

    if (change.InPit !== undefined && !full) {
      if (get(line, "InPit") === true && !car.pitEntry) {
        car.pitEntry = at;
        if (this.underway) this.pushPit(n, laps, at, null);
      } else if (get(line, "InPit") === false && car.pitEntry) {
        if (this.underway) this.pushPit(n, laps, car.pitEntry, (Date.parse(at) - Date.parse(car.pitEntry)) / 1000);
        car.pitEntry = null;
      }
    }
  }

  private pushPit(n: number, lap: number, date: string, lane: number | null) {
    this.push("pits", `${n}|${date}`, { driver_number: n, lap_number: lap, lane_duration: lane, stop_duration: null, date });
  }

  private openLap(n: number, car: CarProgress, at: string) {
    car.lapStart = at;
    car.done = 0;
    this.push("laps", `${n}|${car.laps + 1}`, this.lapRow(n, car.laps + 1, at, null, [null, null, null], null));
    this.push("marks", String(n), { driver_number: n, date: at, lap: car.laps + 1, done: 0, total: 1 });
  }

  private closeLap(n: number, car: CarProgress, laps: number, lapTime: number | null, at: string) {
    const start = car.lapStart ?? (lapTime ? new Date(Date.parse(at) - lapTime * 1000).toISOString() : null);
    // A jump of several laps means messages were missed: only the last one is known.
    if (start && laps === car.laps + 1) {
      const elapsed = Math.round(Date.parse(at) - Date.parse(start)) / 1000;
      // The feed gives no time for lap 1 of a race: measure it from the start.
      const duration = lapTime ?? (this.isRace && laps === 1 ? elapsed : null);
      this.push("laps", `${n}|${laps}`, this.lapRow(n, laps, start, duration, [...car.sectors], car.trap));
    }
    car.laps = laps;
    car.sectors = [null, null, null];
    if (this.isRace && (this.flagged || laps === this.totalLaps)) {
      car.lapStart = null;
      this.push("marks", String(n), { driver_number: n, date: at, lap: laps + 1, done: 0, total: 1 });
    } else {
      this.openLap(n, car, at);
    }
  }

  private lapRow(n: number, lap: number, start: string, duration: number | null, sectors: (number | null)[], trap: number | null): Lap {
    return {
      driver_number: n, lap_number: lap, date_start: start, lap_duration: duration,
      duration_sector_1: sectors[0], duration_sector_2: sectors[1], duration_sector_3: sectors[2],
      i1_speed: null, i2_speed: null, st_speed: trap, is_pit_out_lap: false,
      segments_sector_1: [], segments_sector_2: [], segments_sector_3: [],
    };
  }

  private onSegments(n: number, car: CarProgress, change: Json, line: unknown, at: string, full: boolean) {
    if (!isObject(change.Sectors) || !Object.values(change.Sectors).some((s) => get(s, "Segments") !== undefined)) return;
    let total = 0;
    let done = 0;
    for (const sector of list(get(line, "Sectors"))) {
      for (const segment of list(get(sector, "Segments"))) {
        total++;
        if (num(get(segment, "Status"))) done = total;
      }
    }
    if (full || !total || !car.lapStart || done <= car.done || done >= total) {
      // `done === total` is the finish line, which the lap count reports exactly.
      if (full) car.done = done;
      return;
    }
    // The old lap's segments are still lit for a moment after the line.
    if (car.done === 0 && done > total / 2) return;
    car.done = done;
    this.push("marks", String(n), { driver_number: n, date: at, lap: car.laps + 1, done, total });
  }

  private onStints(delta: unknown) {
    const lines = get(delta, "Lines");
    if (!isObject(lines)) return;
    for (const number of Object.keys(lines)) {
      const n = num(number);
      if (!n) continue;
      let start = 1;
      list(get(get(get(this.state.TimingAppData, "Lines"), number), "Stints")).forEach((s, i) => {
        const age = num(get(s, "StartLaps")) ?? 0;
        const laps = Math.max(0, (num(get(s, "TotalLaps")) ?? age) - age);
        const compound = text(get(s, "Compound"));
        if (compound) {
          this.push("stints", `${n}|${i}`, {
            driver_number: n, stint_number: i + 1, compound: compound as Stint["compound"],
            lap_start: start, lap_end: Math.max(start, start + laps - 1), tyre_age_at_start: age,
          });
        }
        start += laps;
      });
    }
  }

  private onWeather(at: string) {
    const w = this.state.WeatherData;
    const value = (key: string) => num(get(w, key)) ?? 0;
    this.push("weather", "all", {
      air_temperature: value("AirTemp"), track_temperature: value("TrackTemp"), humidity: value("Humidity"),
      pressure: value("Pressure"), rainfall: value("Rainfall"), wind_direction: value("WindDirection"),
      wind_speed: value("WindSpeed"), date: at,
    });
  }

  private onRaceControl() {
    list(get(this.state.RaceControlMessages, "Messages")).forEach((m, i) => {
      const date = iso(get(m, "Utc"));
      const message = text(get(m, "Message"));
      if (!date || !message) return;
      this.push("raceControl", String(i), {
        category: text(get(m, "Category")), flag: text(get(m, "Flag")) || null, message, scope: text(get(m, "Scope")) || null,
        sector: num(get(m, "Sector")), driver_number: num(get(m, "RacingNumber")), lap_number: num(get(m, "Lap")), date,
      });
    });
  }

  private onRadio() {
    const base = text(get(this.info, "Path"));
    if (!/^[\w./-]+$/.test(base) || base.includes("..")) return;
    list(get(this.state.TeamRadio, "Captures")).forEach((c, i) => {
      const date = iso(get(c, "Utc"));
      const path = text(get(c, "Path"));
      const n = num(get(c, "RacingNumber"));
      if (!date || !n || !/^TeamRadio\/[\w.-]+\.mp3$/.test(path)) return;
      this.push("radios", String(i), {
        driver_number: n, date, recording_url: `https://livetiming.formula1.com/static/${base}${path}`,
      });
    });
  }

  /** Rows recorded after `since`; pass 0 for everything. */
  rows(since: number): LiveRows {
    return Object.fromEntries(
      Object.entries(this.log).map(([kind, entries]) => {
        let i = entries.length;
        while (i > 0 && entries[i - 1].seq > since) i--;
        return [kind, entries.slice(i).map((e) => e.row)];
      }),
    ) as unknown as LiveRows;
  }
}

/** Merge fresh rows into existing ones: keyed kinds replace, the others append. */
export function mergeRows(into: LiveRows, fresh: LiveRows) {
  into.positions.push(...fresh.positions);
  into.intervals.push(...fresh.intervals);
  into.weather.push(...fresh.weather);
  into.raceControl.push(...fresh.raceControl);
  into.radios.push(...fresh.radios);
  into.marks.push(...fresh.marks);
  const replace = <K extends "drivers" | "laps" | "stints" | "pits" | "results">(kind: K, id: (row: LiveRows[K][number]) => string) => {
    const rows = new Map((into[kind] as LiveRows[K][number][]).map((r) => [id(r), r]));
    for (const row of fresh[kind] as LiveRows[K][number][]) rows.set(id(row), row);
    (into[kind] as LiveRows[K][number][]) = [...rows.values()];
  };
  replace("drivers", (r) => String(r.driver_number));
  replace("laps", (r) => `${r.driver_number}|${r.lap_number}`);
  replace("stints", (r) => `${r.driver_number}|${r.stint_number}`);
  replace("pits", (r) => `${r.driver_number}|${r.date}`);
  replace("results", (r) => String(r.driver_number));
}

export const emptyRows = (): LiveRows => ({
  drivers: [], positions: [], intervals: [], laps: [], stints: [], pits: [], weather: [],
  raceControl: [], radios: [], results: [], marks: [],
});
