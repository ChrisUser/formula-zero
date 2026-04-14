import type {
  Driver,
  CarLocation,
  CarData,
  Position,
  Interval,
  Lap,
  Stint,
  PitStop,
  Weather,
  RaceControlMessage,
  TeamRadio,
  Session,
  Meeting,
  SessionKey,
} from "@/types/f1";

class OpenF1Error extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "OpenF1Error";
  }
}

// ---- Rate-limited request queue ----
// OpenF1 free tier: 3 req/s, 30 req/min.
// We run requests serially with 700ms spacing → ~1.4 req/s, ~25 req/30s.
// This leaves headroom and avoids any burst issues.

const queue: Array<{
  execute: () => Promise<void>;
}> = [];
let running = false;
let lastRequestTime = 0;
const MIN_INTERVAL_MS = 700;

async function processQueue() {
  if (running) return;
  running = true;

  while (queue.length > 0) {
    const now = Date.now();
    const waitTime = Math.max(0, MIN_INTERVAL_MS - (now - lastRequestTime));
    if (waitTime > 0) {
      await new Promise((r) => setTimeout(r, waitTime));
    }

    const item = queue.shift();
    if (!item) break;

    lastRequestTime = Date.now();
    await item.execute();
  }

  running = false;
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    queue.push({
      execute: () => fn().then(resolve, reject),
    });
    processQueue();
  });
}

/** Drain any pending queued requests (e.g. on session change). */
export function clearRequestQueue() {
  queue.length = 0;
}

/**
 * OpenF1 API filter operators are encoded as part of the parameter name.
 * Example: `date>=2024-03-10T14:00:00` becomes query param `date%3E%3D=2024-03-10T14:00:00`
 * The `>=`, `<=`, `>`, `<` are appended to the key name, and the `>` / `<` chars
 * get URL-encoded by the browser/fetch automatically.
 *
 * Tested against live API: `?date%3E=2026-03-29T04:10:20` returns filtered results (200 OK).
 */
function buildQueryString(params: object): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
    if (value === undefined || value === null) continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

async function fetchEndpointRaw<T>(
  endpoint: string,
  params: object = {},
  retries = 2,
): Promise<T[]> {
  const qs = buildQueryString(params);
  const url = `/api/f1/${endpoint}${qs}`;

  const res = await fetch(url);

  if (res.status === 429 && retries > 0) {
    const retryAfter = parseInt(res.headers.get("Retry-After") || "3", 10);
    await new Promise((r) => setTimeout(r, retryAfter * 1000));
    return fetchEndpointRaw<T>(endpoint, params, retries - 1);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new OpenF1Error(res.status, `${endpoint} failed (${res.status}): ${body}`);
  }

  return res.json();
}

function fetchEndpoint<T>(
  endpoint: string,
  params: object = {},
): Promise<T[]> {
  return enqueue(() => fetchEndpointRaw<T>(endpoint, params));
}

// ---- Endpoint functions ----

export interface DriverParams {
  session_key?: SessionKey;
  driver_number?: number;
  meeting_key?: number;
}

export function fetchDrivers(params: DriverParams = {}) {
  return fetchEndpoint<Driver>("drivers", params);
}

export interface LocationParams {
  session_key?: SessionKey;
  driver_number?: number;
  "date>"?: string;
  "date>="?: string;
  "date<"?: string;
  "date<="?: string;
}

export function fetchLocations(params: LocationParams = {}) {
  return fetchEndpoint<CarLocation>("location", params);
}

export interface CarDataParams {
  session_key?: SessionKey;
  driver_number?: number;
  "date>"?: string;
  "date>="?: string;
}

export function fetchCarData(params: CarDataParams = {}) {
  return fetchEndpoint<CarData>("car_data", params);
}

export interface PositionParams {
  session_key?: SessionKey;
  driver_number?: number;
}

export function fetchPositions(params: PositionParams = {}) {
  return fetchEndpoint<Position>("position", params);
}

export interface IntervalParams {
  session_key?: SessionKey;
  driver_number?: number;
}

export function fetchIntervals(params: IntervalParams = {}) {
  return fetchEndpoint<Interval>("intervals", params);
}

export interface LapParams {
  session_key?: SessionKey;
  driver_number?: number;
  lap_number?: number;
  "lap_number>="?: number;
}

export function fetchLaps(params: LapParams = {}) {
  return fetchEndpoint<Lap>("laps", params);
}

export interface StintParams {
  session_key?: SessionKey;
  driver_number?: number;
}

export function fetchStints(params: StintParams = {}) {
  return fetchEndpoint<Stint>("stints", params);
}

export interface PitParams {
  session_key?: SessionKey;
  driver_number?: number;
}

export function fetchPitStops(params: PitParams = {}) {
  return fetchEndpoint<PitStop>("pit", params);
}

export interface WeatherParams {
  session_key?: SessionKey;
  "date>="?: string;
}

export function fetchWeather(params: WeatherParams = {}) {
  return fetchEndpoint<Weather>("weather", params);
}

export interface RaceControlParams {
  session_key?: SessionKey;
  "date>="?: string;
  driver_number?: number;
}

export function fetchRaceControl(params: RaceControlParams = {}) {
  return fetchEndpoint<RaceControlMessage>("race_control", params);
}

export interface TeamRadioParams {
  session_key?: SessionKey;
  "date>="?: string;
  driver_number?: number;
}

export function fetchTeamRadio(params: TeamRadioParams = {}) {
  return fetchEndpoint<TeamRadio>("team_radio", params);
}

export interface SessionParams {
  session_key?: SessionKey;
  meeting_key?: number;
  year?: number;
}

export function fetchSessions(params: SessionParams = {}) {
  return fetchEndpoint<Session>("sessions", params);
}

export interface MeetingParams {
  meeting_key?: number;
  year?: number;
}

export function fetchMeetings(params: MeetingParams = {}) {
  return fetchEndpoint<Meeting>("meetings", params);
}

// ---- MultiViewer API (separate, not rate-limited) ----

import type { MultiViewerTrackData } from "@/types/f1";

export async function fetchTrackMap(
  circuitKey: number,
  year: number,
): Promise<MultiViewerTrackData> {
  const res = await fetch(`/api/multiviewer/circuits/${circuitKey}/${year}`);
  if (!res.ok) throw new Error(`MultiViewer API failed: ${res.status}`);
  return res.json();
}
