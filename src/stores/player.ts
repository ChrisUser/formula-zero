import { create } from "zustand";
import lapProfiles from "@/data/lap-profiles.json";
import { emptyRows, mergeRows, type LiveRows } from "@/lib/liveFeed";
import { MarkPositions } from "@/lib/markPositions";
import { ApiError, describeError, fetchLiveRows, fetchTrackMap, query } from "@/lib/openf1";
import { TelemetryStore, type CarSample } from "@/lib/telemetry";
import { Timeline, type Snapshot, type StatusSpan } from "@/lib/timeline";
import { applyLapProfile, createRotator, getTrackPointAtProgress, type Point } from "@/lib/trackUtils";
import type { ChampionshipDriver, ChampionshipTeam, Driver, Meeting, MultiViewerTrackData, Session } from "@/types/f1";
import { useUIStore } from "./uiStore";

export const SPEEDS = [1, 2, 5, 10, 20] as const;
export type Speed = (typeof SPEEDS)[number];

const TICK_MS = 250;
const LIVE_POLL_MS = 2_000;
/** Play slightly behind real time, so a car's next timing loop is usually known. */
const LIVE_DELAY_MS = 8_000;

export interface TrackGeometry {
  outline: Point[];
  corners: { label: string; point: Point }[];
}

interface PlayerState {
  phase: "picker" | "loading" | "ready";
  progress: number;
  loadLabel: string;
  error: string | null;
  /** Datasets that could not be loaded; the rest of the dashboard still works. */
  missing: string[];
  meeting: Meeting | null;
  session: Session | null;

  snapshot: Snapshot | null;
  isRace: boolean;
  start: number;
  end: number;
  totalLaps: number;
  spans: StatusSpan[];
  lapStarts: number[];
  track: TrackGeometry | null;
  championship: { drivers: ChampionshipDriver[]; teams: ChampionshipTeam[] };
  /** Drivers with championship points who are not in this session. */
  absentDrivers: Driver[];

  time: number;
  playing: boolean;
  speed: Speed;
  live: boolean;
  followingLive: boolean;
  liveError: string | null;

  open: (meeting: Meeting, session: Session, from: "start" | "end" | "live" | number) => Promise<void>;
  close: () => void;
  togglePlay: () => void;
  seek: (time: number) => void;
  setSpeed: (speed: Speed) => void;
  goLive: () => void;
}

// ---- Non-reactive engine state, read by the canvas at 60 fps ----

let timeline: Timeline | null = null;
let telemetry: TelemetryStore | null = null;
let liveRows: LiveRows | null = null;
let liveSequence = 0;
const marks = new MarkPositions();
let lapProfile: number[] | undefined;
let rotate: ((p: Point) => Point) | null = null;
let ticker: ReturnType<typeof setInterval> | undefined;
let poller: ReturnType<typeof setTimeout> | undefined;
let loading: AbortController | null = null;
/** Virtual time was `virtual` when the wall clock read `wall`. */
let anchor = { virtual: 0, wall: 0 };

const liveEdge = () => Date.now() - LIVE_DELAY_MS;

/** Current virtual time, accurate between store updates. */
export function currentTime(): number {
  const s = usePlayer.getState();
  if (s.live && s.followingLive) return liveEdge();
  if (!s.playing) return anchor.virtual;
  return Math.min(s.end, anchor.virtual + (Date.now() - anchor.wall) * s.speed);
}

export interface CarDot {
  point: Point;
  /** False when derived from lap timing because no GPS sample is available. */
  gps: boolean;
}

export function carDot(driver: number, at: number): CarDot | null {
  const raw = telemetry?.position(driver, at);
  if (raw && rotate) return { point: rotate(raw), gps: true };
  const outline = usePlayer.getState().track?.outline;
  if (!outline) return null;
  let share: number | null = null;
  if (liveRows) share = marks.at(driver, at);
  else {
    const lap = timeline?.activeLap(driver, at);
    if (lap && Number.isFinite(lap.end)) share = (at - lap.start) / (lap.end - lap.start);
  }
  return share === null ? null : { point: getTrackPointAtProgress(outline, applyLapProfile(lapProfile, share)), gps: false };
}

export const carSample = (driver: number, at: number): CarSample | null =>
  telemetry?.car(driver, at) ?? null;

export const carState = (driver: number, at: number) => telemetry?.carState(driver, at) ?? "idle";

function stopEngine() {
  loading?.abort();
  clearInterval(ticker);
  clearTimeout(poller);
  timeline = null;
  telemetry = null;
  rotate = null;
  liveRows = null;
  liveSequence = 0;
  marks.rebuild([]);
}

const idle = {
  phase: "picker" as const, progress: 0, loadLabel: "", error: null, missing: [],
  meeting: null, session: null, snapshot: null, isRace: false, start: 0, end: 0,
  totalLaps: 0, spans: [], lapStarts: [], track: null,
  championship: { drivers: [], teams: [] }, absentDrivers: [],
  time: 0, playing: false, speed: 1 as Speed, live: false, followingLive: false, liveError: null,
};

/** Look drivers up in the season's other sessions: numbers are reused between seasons. */
async function findDrivers(numbers: number[], year: number, signal: AbortSignal): Promise<Driver[]> {
  const meetings = new Set((await query("meetings", { year }, signal)).map((m) => m.meeting_key));
  const found = await Promise.all(
    numbers.map(async (n) => (await query("drivers", { driver_number: n }, signal)).findLast((d) => meetings.has(d.meeting_key) && d.full_name)),
  );
  return found.filter((d): d is Driver => d !== undefined);
}

function setUrl(session: number | null) {
  const url = new URL(window.location.href);
  url.search = session ? `?session=${session}` : "";
  window.history.replaceState(null, "", url);
}

export const usePlayer = create<PlayerState>()((set, get) => {
  function render() {
    if (!timeline) return;
    const s = get();
    if (s.live) timeline.end = Math.max(timeline.start + 60_000, liveEdge());
    const time = currentTime();
    const finished = !s.live && s.playing && time >= s.end;
    if (finished) anchor = { virtual: s.end, wall: Date.now() };

    const selected = useUIStore.getState().selectedDriverNumber;
    telemetry?.ensure(time, selected ? [selected] : []);
    set({
      time,
      end: timeline.end,
      snapshot: timeline.snapshot(time),
      ...(finished ? { playing: false } : {}),
      // Playing faster than real time eventually catches up with the live edge.
      ...(s.live && !s.followingLive && time >= timeline.end - 500 ? { followingLive: true, speed: 1 as Speed } : {}),
    });
  }

  function publishTimeline() {
    if (!timeline) return;
    const { isRace, start, end, totalLaps, spans, lapStarts } = timeline;
    set({ isRace, start, end, totalLaps, spans, lapStarts });
  }

  function startTicking(key: number) {
    setUrl(key);
    render();
    ticker = setInterval(render, TICK_MS);
  }

  function buildTrack(map: MultiViewerTrackData | null, circuitKey: number): TrackGeometry | null {
    if (!map?.x?.length) return null;
    const turn = createRotator(map.x, map.y, map.rotation);
    rotate = turn;
    lapProfile = (lapProfiles as Record<string, { knots: number[] }>)[circuitKey]?.knots;
    return {
      outline: map.x.map((x, i) => turn({ x, y: map.y[i] })),
      corners: (map.corners ?? []).map((c) => ({ label: `${c.number}${c.letter ?? ""}`, point: turn(c.trackPosition) })),
    };
  }

  /** Copy the accumulated live rows into the timeline's data. */
  function applyLive(target: Timeline, rows: LiveRows, scheduledLaps: number | null) {
    Object.assign(target.data, rows, { scheduledLaps });
    target.rebuild();
    marks.rebuild(rows.marks);
  }

  async function pollLive(key: number) {
    const current = timeline;
    if (!current || !liveRows) return;
    let over = false;
    try {
      const update = await fetchLiveRows(key, liveSequence);
      if (timeline !== current || !liveRows) return;
      if (update.sequence < liveSequence) liveRows = emptyRows(); // the server restarted
      const restarted = update.sequence < liveSequence;
      liveSequence = restarted ? 0 : update.sequence;
      if (!restarted && Object.values(update.rows).some((rows) => rows.length)) {
        mergeRows(liveRows, update.rows);
        applyLive(current, liveRows, update.totalLaps);
        publishTimeline();
      }
      over = !update.live;
      set({ liveError: update.connected || over ? null : "Live timing was interrupted. Reconnecting." });
    } catch (error) {
      if (timeline !== current) return;
      over = error instanceof ApiError && error.code === "session_over";
      set({ liveError: over ? null : describeError(error) });
    }
    if (over) {
      anchor = { virtual: currentTime(), wall: Date.now() };
      set({ live: false, followingLive: false, playing: false });
    } else {
      poller = setTimeout(() => pollLive(key), LIVE_POLL_MS);
    }
  }

  return {
    ...idle,

    open: async (meeting, session, from) => {
      stopEngine();
      const controller = new AbortController();
      loading = controller;
      const { signal } = controller;
      useUIStore.getState().selectDriver(null);
      set({ ...idle, phase: "loading", meeting, session, loadLabel: "Contacting OpenF1" });

      const key = session.session_key;
      const missing: string[] = [];
      let done = 0;
      const TOTAL = 14;
      const step = async <T,>(label: string, work: Promise<T>, fallback: T, required = false): Promise<T> => {
        try {
          return await work;
        } catch (error) {
          if (required || signal.aborted) throw error;
          if (!(error instanceof ApiError && error.status === 404)) missing.push(label);
          return fallback;
        } finally {
          if (!signal.aborted) set({ progress: ++done / TOTAL, loadLabel: `Loaded ${label}` });
        }
      };
      const rows = { session_key: key };

      try {
        const isRace = session.session_type === "Race";
        const mapRequest = step("track map", fetchTrackMap(session.circuit_key, session.year, signal), null);
        if (from === "live") {
          const [first, map] = await Promise.all([
            step("live timing", fetchLiveRows(key, 0, signal), null, true),
            mapRequest,
          ]);
          if (signal.aborted) return;
          // The log holds every revision of a lap or stint: keep the latest of each.
          liveRows = emptyRows();
          mergeRows(liveRows, first!.rows);
          liveSequence = first!.sequence;
          timeline = new Timeline({ session, ...liveRows });
          applyLive(timeline, liveRows, first!.totalLaps);
          publishTimeline();
          anchor = { virtual: liveEdge(), wall: Date.now() };
          set({ phase: "ready", track: buildTrack(map, session.circuit_key), missing, live: true, followingLive: true, playing: true });
          startTicking(key);
          poller = setTimeout(() => pollLive(key), LIVE_POLL_MS);
          return;
        }
        const [drivers, laps, positions, intervals, stints, pits, weather, raceControl, radios, results, map, dStandings, tStandings] =
          await Promise.all([
            step("drivers", query("drivers", rows, signal), [], true),
            step("laps", query("laps", rows, signal), []),
            step("positions", query("position", rows, signal), []),
            step("gaps", isRace ? query("intervals", rows, signal) : Promise.resolve([]), []),
            step("tyre stints", query("stints", rows, signal), []),
            step("pit stops", query("pit", rows, signal), []),
            step("weather", query("weather", rows, signal), []),
            step("race control", query("race_control", rows, signal), []),
            step("team radio", query("team_radio", rows, signal), []),
            step("results", query("session_result", rows, signal), []),
            mapRequest,
            step("driver standings", isRace ? query("championship_drivers", rows, signal) : Promise.resolve([]), []),
            step("team standings", isRace ? query("championship_teams", rows, signal) : Promise.resolve([]), []),
          ]);
        if (signal.aborted) return;
        if (drivers.length === 0) throw new ApiError(404, "empty");

        timeline = new Timeline({ session, drivers, positions, intervals, laps, stints, pits, weather, raceControl, radios, results });
        telemetry = new TelemetryStore(key);
        const track = buildTrack(map, session.circuit_key);
        const now = Date.now();
        publishTimeline();
        const at = from === "start" ? timeline.start : from === "end" ? timeline.end : from;
        anchor = { virtual: Math.min(timeline.end, Math.max(timeline.start, at)), wall: now };
        set({
          phase: "ready", track, missing, playing: from === "start",
          championship: { drivers: dStandings, teams: tStandings },
        });
        startTicking(key);

        const present = new Set(drivers.map((d) => d.driver_number));
        const absent = dStandings.map((d) => d.driver_number).filter((n) => !present.has(n));
        if (absent.length) {
          const found = await findDrivers(absent, session.year, signal).catch(() => []);
          if (!signal.aborted) set({ absentDrivers: found });
        }
      } catch (error) {
        if (signal.aborted) return;
        stopEngine();
        set({
          ...idle,
          error: error instanceof ApiError && error.code === "empty"
            ? "OpenF1 has no data for this session. Pick another one."
            : describeError(error),
        });
      }
    },

    close: () => {
      stopEngine();
      setUrl(null);
      set(idle);
    },

    togglePlay: () => {
      const s = get();
      if (s.phase !== "ready") return;
      const now = currentTime();
      const restart = !s.playing && !s.live && now >= s.end;
      anchor = { virtual: restart ? s.start : now, wall: Date.now() };
      set({ playing: !s.playing, followingLive: false });
      render();
    },

    seek: (time) => {
      const s = get();
      if (s.phase !== "ready") return;
      anchor = { virtual: Math.min(s.end, Math.max(s.start, time)), wall: Date.now() };
      set({ followingLive: false });
      render();
    },

    setSpeed: (speed) => {
      anchor = { virtual: currentTime(), wall: Date.now() };
      set({ speed, followingLive: false });
    },

    goLive: () => {
      if (!get().live) return;
      set({ followingLive: true, playing: true, speed: 1 });
      render();
    },
  };
});
