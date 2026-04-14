"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useSessionStore } from "@/stores/sessionStore";
import { useRaceStore } from "@/stores/raceStore";
import { useUIStore } from "@/stores/uiStore";
import {
  fetchDrivers, fetchPositions, fetchIntervals, fetchLaps,
  fetchStints, fetchPitStops, fetchWeather, fetchRaceControl,
  fetchTeamRadio, fetchTrackMap, clearRequestQueue,
} from "@/lib/openf1";
import {
  rotateTrackPoints, buildDriverAbsoluteTimeline,
  getTrackProgressAtAbsoluteTime, getTrackPointAtProgress,
  getCurrentLapAtAbsoluteTime,
  type Point, type AbsoluteLapEntry,
} from "@/lib/trackUtils";
import type {
  Position, Interval, Lap, CarData, RaceControlMessage, TeamRadio,
} from "@/types/f1";

export type AppPhase = "picker" | "loading" | "ready";

interface LiveDataState {
  phase: AppPhase;
  loadProgress: number;
  loadLabel: string;
  isPolling: boolean;
  isStale: boolean;
  lastUpdate: number | null;
  errors: string[];
  isReplay: boolean;
  isPaused: boolean;
  replaySpeed: number;
  currentLap: number;
  totalLaps: number;
}

const TOTAL_LOAD_STEPS = 10;

// ---- Module-level replay data ----
let rawPositions: Position[] = [];
let rawIntervals: Interval[] = [];
let rawLaps: Lap[] = [];
let rawRaceControl: RaceControlMessage[] = [];
let rawTeamRadio: TeamRadio[] = [];
let mvTrackPointsCache: Point[] = [];
let preRaceMessages: RaceControlMessage[] = [];

// Absolute-time driver timelines (driver_number -> timeline)
let driverTimelines: Map<number, AbsoluteLapEntry[]> = new Map();
let lapsByDriver: Map<number, Lap[]> = new Map();
let totalRaceLaps = 0;

// Absolute time boundaries — earliest/latest timestamp across all data
let raceStartAbsolute = 0;
let raceEndAbsolute = 0;

function buildAllTimelines(laps: Lap[]) {
  driverTimelines = new Map();
  lapsByDriver = new Map();
  totalRaceLaps = 0;

  const byDriver = new Map<number, Lap[]>();
  for (const lap of laps) {
    const arr = byDriver.get(lap.driver_number) || [];
    arr.push(lap);
    byDriver.set(lap.driver_number, arr);
    if (lap.lap_number > totalRaceLaps) totalRaceLaps = lap.lap_number;
  }

  byDriver.forEach((driverLaps, driverNum) => {
    const sorted = [...driverLaps].sort((a, b) => a.lap_number - b.lap_number);
    lapsByDriver.set(driverNum, sorted);
    driverTimelines.set(driverNum, buildDriverAbsoluteTimeline(sorted));
  });
}

function splitPreRaceMessages(messages: RaceControlMessage[]) {
  const startIdx = messages.findIndex(
    (m) => m.message?.toUpperCase().includes("SESSION STARTED") ||
           m.message?.toUpperCase().includes("GREEN LIGHT"),
  );
  preRaceMessages = startIdx > 0 ? messages.slice(0, startIdx) : [];
}

function computeRaceTimeBounds() {
  // Use the first timed lap's start as raceStartAbsolute — NOT the first position data.
  // Position data can start 70+ minutes before the race (practice starts, formation lap).
  let lapEarliest = Infinity;
  let latest = 0;

  // Find the earliest lap date_start across all drivers
  driverTimelines.forEach((timeline) => {
    if (timeline.length > 0 && timeline[0].startMs < lapEarliest) {
      lapEarliest = timeline[0].startMs;
    }
  });

  // Find the latest timestamp across all data for raceEndAbsolute
  for (const p of rawPositions) { const t = new Date(p.date).getTime(); if (t > latest) latest = t; }
  for (const m of rawRaceControl) { const t = new Date(m.date).getTime(); if (t > latest) latest = t; }
  for (const r of rawTeamRadio) { const t = new Date(r.date).getTime(); if (t > latest) latest = t; }

  if (lapEarliest < Infinity) {
    raceStartAbsolute = lapEarliest;
    raceEndAbsolute = latest > lapEarliest ? latest : lapEarliest + 7200000; // fallback 2h
  }
}

/**
 * Compute all 20 drivers' track positions at a given absolute virtual time.
 */
function computePositionsAtAbsoluteTime(trackPoints: Point[], virtualTimeMs: number): Map<number, Point> {
  const positions = new Map<number, Point>();
  if (trackPoints.length === 0) return positions;

  driverTimelines.forEach((timeline, driverNum) => {
    const progress = getTrackProgressAtAbsoluteTime(timeline, virtualTimeMs);
    positions.set(driverNum, getTrackPointAtProgress(trackPoints, progress));
  });

  return positions;
}

/**
 * Get the leader's current lap at a given absolute time.
 */
function getLeaderLapAtTime(virtualTimeMs: number): number {
  let maxLap = 0;
  driverTimelines.forEach((timeline) => {
    const lap = getCurrentLapAtAbsoluteTime(timeline, virtualTimeMs);
    if (lap > maxLap) maxLap = lap;
  });
  return maxLap;
}

function synthesizeTelemetry(driverNum: number, virtualTimeMs: number): CarData | null {
  const timeline = driverTimelines.get(driverNum);
  const laps = lapsByDriver.get(driverNum);
  if (!timeline || !laps || timeline.length === 0) return null;

  // Find the current lap entry
  let currentEntry: AbsoluteLapEntry | null = null;
  for (const entry of timeline) {
    if (virtualTimeMs >= entry.startMs && virtualTimeMs < entry.endMs) {
      currentEntry = entry;
      break;
    }
  }

  const lapData = currentEntry
    ? laps.find((l) => l.lap_number === currentEntry!.lapNumber)
    : laps[laps.length - 1];

  const progress = getTrackProgressAtAbsoluteTime(timeline, virtualTimeMs);
  const baseSpeed = lapData
    ? Math.max(lapData.i1_speed ?? 200, lapData.i2_speed ?? 200, lapData.st_speed ?? 200)
    : 250;

  const lapPhase = progress * Math.PI * 2 * 5;
  const speedVariation = Math.sin(lapPhase) * 0.35;
  const speed = Math.round(baseSpeed * (0.65 + 0.35 * (1 + speedVariation) / 2));

  const isAccelerating = Math.cos(lapPhase) > 0;
  const throttle = isAccelerating ? Math.min(100, Math.round(70 + speed * 0.1)) : Math.round(Math.max(0, speed * 0.15));
  const brake = isAccelerating ? 0 : Math.round(Math.max(0, (300 - speed) * 0.3));
  const gear = speed < 80 ? 2 : speed < 130 ? 3 : speed < 180 ? 4 : speed < 230 ? 5 : speed < 280 ? 6 : speed < 310 ? 7 : 8;
  const rpm = Math.round(5000 + (speed / 350) * 10000);
  const drs = speed > 280 && progress > 0.15 && progress < 0.85 ? 12 : 0;

  return { driver_number: driverNum, speed, rpm, n_gear: gear, throttle, brake, drs, date: new Date().toISOString() };
}

// ---- Hook ----

export function useLiveData(): LiveDataState & {
  loadSession: (sessionKey: number) => void;
  backToPicker: () => void;
  startReplay: () => void;
  pauseReplay: () => void;
  resumeReplay: () => void;
  stopReplay: () => void;
  setReplaySpeed: (speed: number) => void;
} {
  const { isLive } = useSessionStore();
  const store = useRaceStore();
  const intervalsRef = useRef<ReturnType<typeof setInterval>[]>([]);
  const lastUpdateRef = useRef<number | null>(null);
  const abortRef = useRef(false);
  // Replay timing — all in milliseconds for consistency with absolute timestamps
  const replayWallStartRef = useRef<number>(0);
  const replayMsOffsetRef = useRef<number>(0);
  const replaySpeedRef = useRef<number>(1);

  const [state, setState] = useState<LiveDataState>({
    phase: "picker", loadProgress: 0, loadLabel: "",
    isPolling: false, isStale: false, lastUpdate: null, errors: [],
    isReplay: false, isPaused: false, replaySpeed: 1,
    currentLap: 0, totalLaps: 0,
  });

  const clearAllIntervals = useCallback(() => {
    intervalsRef.current.forEach(clearInterval);
    intervalsRef.current = [];
  }, []);

  const backToPicker = useCallback(() => {
    abortRef.current = true;
    clearAllIntervals(); clearRequestQueue(); store.reset();
    rawPositions = []; rawIntervals = []; rawLaps = [];
    rawRaceControl = []; rawTeamRadio = []; preRaceMessages = [];
    raceStartAbsolute = 0; raceEndAbsolute = 0;
    mvTrackPointsCache = [];
    driverTimelines = new Map(); lapsByDriver = new Map(); totalRaceLaps = 0;
    replaySpeedRef.current = 1;
    setState({
      phase: "picker", loadProgress: 0, loadLabel: "",
      isPolling: false, isStale: false, lastUpdate: null, errors: [],
      isReplay: false, isPaused: false, replaySpeed: 1,
      currentLap: 0, totalLaps: 0,
    });
  }, [clearAllIntervals, store]);

  const stepDone = useCallback((step: number, label: string) => {
    if (abortRef.current) return;
    setState((s) => ({ ...s, loadProgress: step / TOTAL_LOAD_STEPS, loadLabel: label }));
  }, []);

  const loadSession = useCallback(
    async (sessionKey: number) => {
      abortRef.current = false;
      clearAllIntervals(); clearRequestQueue(); store.reset();
      setState((s) => ({
        ...s, phase: "loading", loadProgress: 0, loadLabel: "Loading drivers...",
        errors: [], isReplay: false, isPaused: false,
      }));

      const errors: string[] = [];
      let step = 0;
      async function runStep<T>(label: string, fetcher: () => Promise<T>, onSuccess: (data: T) => void) {
        if (abortRef.current) return;
        setState((s) => ({ ...s, loadLabel: label }));
        try { const data = await fetcher(); if (!abortRef.current) onSuccess(data); }
        catch (e) { errors.push(`${label}: ${e}`); }
        step++; stepDone(step, label);
      }

      await runStep("Loading drivers...", () => fetchDrivers({ session_key: sessionKey }), (data) => store.updateDrivers(data));
      await runStep("Loading positions...", () => fetchPositions({ session_key: sessionKey }), (data) => { rawPositions = data; store.updatePositions(data); });
      await runStep("Loading intervals...", () => fetchIntervals({ session_key: sessionKey }), (data) => { rawIntervals = data; store.updateIntervals(data); });
      await runStep("Loading lap times...", () => fetchLaps({ session_key: sessionKey }), (data) => { rawLaps = data; store.updateLaps(data); buildAllTimelines(data); });
      await runStep("Loading stints...", () => fetchStints({ session_key: sessionKey }), store.updateStints);
      await runStep("Loading pit stops...", () => fetchPitStops({ session_key: sessionKey }), store.updatePitStops);
      await runStep("Loading weather...", () => fetchWeather({ session_key: sessionKey }), (data) => { if (data.length > 0) store.updateWeather(data[data.length - 1]); });
      await runStep("Loading race control...", () => fetchRaceControl({ session_key: sessionKey }), (data) => { rawRaceControl = data; store.setRaceControlMessages(data); splitPreRaceMessages(data); });
      await runStep("Loading team radio...", () => fetchTeamRadio({ session_key: sessionKey }), (data) => { rawTeamRadio = data; store.setTeamRadios(data); });

      const session = useSessionStore.getState().currentSession;
      if (session) {
        await runStep("Loading track map...", () => fetchTrackMap(session.circuit_key, session.year), (data) => {
          const rotated = rotateTrackPoints(data.x, data.y, data.rotation);
          mvTrackPointsCache = rotated; store.setMvTrack(rotated);
        });
      } else { step++; stepDone(step, "Skipped track map"); }

      computeRaceTimeBounds();

      // Place cars at final positions
      if (mvTrackPointsCache.length > 0 && raceEndAbsolute > 0) {
        store.updateDriverTrackPositions(computePositionsAtAbsoluteTime(mvTrackPointsCache, raceEndAbsolute));
      }

      if (abortRef.current) return;
      lastUpdateRef.current = Date.now();
      setState({
        phase: "ready", loadProgress: 1, loadLabel: "Done",
        isPolling: false, isStale: false, lastUpdate: Date.now(), errors,
        isReplay: false, isPaused: false, replaySpeed: 1,
        currentLap: totalRaceLaps, totalLaps: totalRaceLaps,
      });
    },
    [store, clearAllIntervals, stepDone],
  );

  // ---- Replay engine: single absolute clock ----

  const replayTick = useCallback(() => {
    if (raceStartAbsolute === 0 || mvTrackPointsCache.length === 0) return;

    // Compute virtual absolute time
    const wallElapsedMs = (Date.now() - replayWallStartRef.current) * replaySpeedRef.current;
    const virtualTime = raceStartAbsolute + replayMsOffsetRef.current + wallElapsedMs;

    // All filtering uses the same absolute virtual time
    const filterByDate = <T extends { date: string }>(arr: T[]) =>
      arr.filter((item) => new Date(item.date).getTime() <= virtualTime);

    const positions = filterByDate(rawPositions);
    if (positions.length > 0) store.updatePositions(positions);

    const intervals = filterByDate(rawIntervals);
    if (intervals.length > 0) store.updateIntervals(intervals);

    // Race control: pre-race messages always shown + filtered in-race
    const inRace = filterByDate(rawRaceControl).filter((m) => !preRaceMessages.includes(m));
    store.setRaceControlMessages([...preRaceMessages, ...inRace]);

    store.setTeamRadios(filterByDate(rawTeamRadio));

    // Car dots use the same virtual time
    store.updateDriverTrackPositions(computePositionsAtAbsoluteTime(mvTrackPointsCache, virtualTime));

    // Telemetry for selected driver
    const uiSelected = useUIStore.getState().selectedDriverNumber;
    const driverNums = Array.from(useRaceStore.getState().drivers.keys());
    const telemetryTarget = uiSelected ?? driverNums[0];
    if (telemetryTarget) {
      const telemetry = synthesizeTelemetry(telemetryTarget, virtualTime);
      if (telemetry) store.updateCarData([telemetry]);
    }

    // Current lap from leader
    const lap = getLeaderLapAtTime(virtualTime);
    setState((s) => ({ ...s, currentLap: lap }));
  }, [store]);

  const startReplay = useCallback(() => {
    if (raceStartAbsolute === 0) return;
    clearAllIntervals();

    replayWallStartRef.current = Date.now();
    replayMsOffsetRef.current = 0;
    replaySpeedRef.current = 1;

    // Pre-populate with positions/intervals from right before race start
    // so the standings grid shows the starting order immediately
    const preRacePositions = rawPositions.filter(
      (p) => new Date(p.date).getTime() <= raceStartAbsolute,
    );
    const preRaceIntervals = rawIntervals.filter(
      (i) => new Date(i.date).getTime() <= raceStartAbsolute,
    );
    store.updatePositions(preRacePositions.length > 0 ? preRacePositions : []);
    store.updateIntervals(preRaceIntervals.length > 0 ? preRaceIntervals : []);
    store.setRaceControlMessages([...preRaceMessages]);
    store.setTeamRadios([]);
    store.updateDriverTrackPositions(new Map());

    const id = setInterval(replayTick, 100);
    intervalsRef.current.push(id);

    setState((s) => ({ ...s, isReplay: true, isPaused: false, replaySpeed: 1, currentLap: 0, totalLaps: totalRaceLaps }));
  }, [store, clearAllIntervals, replayTick]);

  const pauseReplay = useCallback(() => {
    // Freeze: save elapsed ms, stop ticking
    const wallElapsedMs = (Date.now() - replayWallStartRef.current) * replaySpeedRef.current;
    replayMsOffsetRef.current += wallElapsedMs;
    replayWallStartRef.current = Date.now();
    clearAllIntervals();
    setState((s) => ({ ...s, isPaused: true }));
  }, [clearAllIntervals]);

  const resumeReplay = useCallback(() => {
    replayWallStartRef.current = Date.now();
    const id = setInterval(replayTick, 100);
    intervalsRef.current.push(id);
    setState((s) => ({ ...s, isPaused: false }));
  }, [replayTick]);

  const stopReplay = useCallback(() => {
    clearAllIntervals();
    store.updatePositions(rawPositions);
    store.updateIntervals(rawIntervals);
    store.setRaceControlMessages(rawRaceControl);
    store.setTeamRadios(rawTeamRadio);
    if (mvTrackPointsCache.length > 0 && raceEndAbsolute > 0) {
      store.updateDriverTrackPositions(computePositionsAtAbsoluteTime(mvTrackPointsCache, raceEndAbsolute));
    }
    setState((s) => ({ ...s, isReplay: false, isPaused: false, currentLap: totalRaceLaps }));
  }, [store, clearAllIntervals]);

  const setReplaySpeed = useCallback((speed: number) => {
    // Save accumulated virtual ms at the old speed
    const wallElapsedMs = (Date.now() - replayWallStartRef.current) * replaySpeedRef.current;
    replayMsOffsetRef.current += wallElapsedMs;
    replayWallStartRef.current = Date.now();
    replaySpeedRef.current = speed;
    setState((s) => ({ ...s, replaySpeed: speed }));
  }, []);

  // Stale detection
  useEffect(() => {
    if (!isLive || state.phase !== "ready") return;
    const check = setInterval(() => {
      if (lastUpdateRef.current && Date.now() - lastUpdateRef.current > 60000) {
        const msgs = useRaceStore.getState().raceControlMessages;
        const hasRedFlag = msgs.some(
          (m) => m.flag === "RED" && !msgs.some(
            (later) => later.flag === "GREEN" && new Date(later.date) > new Date(m.date),
          ),
        );
        setState((s) => ({ ...s, isStale: !hasRedFlag }));
      }
    }, 10000);
    return () => clearInterval(check);
  }, [isLive, state.phase]);

  useEffect(() => {
    return () => { abortRef.current = true; clearAllIntervals(); clearRequestQueue(); };
  }, [clearAllIntervals]);

  return {
    ...state, loadSession, backToPicker,
    startReplay, pauseReplay, resumeReplay, stopReplay, setReplaySpeed,
  };
}
