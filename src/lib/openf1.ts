import type {
  ChampionshipDriver, ChampionshipTeam, Driver, Interval, Lap, Meeting,
  MultiViewerTrackData, PitStop, Position, RaceControlMessage, Session,
  SessionResult, Stint, TeamRadio, Weather,
} from "@/types/f1";
import outlines from "@/data/outlines.json";
import type { LiveRows } from "./liveFeed";
import type { CompactCarData, CompactLocations } from "./compact";

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
    this.name = "ApiError";
  }
}

async function getJson<T>(url: string, signal?: AbortSignal, retries = 1): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "offline");
  }
  if (res.status === 429 && retries > 0) {
    const seconds = Math.min(30, Number(res.headers.get("Retry-After")) || 5);
    await new Promise((r) => setTimeout(r, seconds * 1000));
    signal?.throwIfAborted();
    return getJson(url, signal, retries - 1);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, body?.error ?? "unknown");
  }
  return res.json();
}

export interface EndpointRows {
  meetings: Meeting;
  sessions: Session;
  drivers: Driver;
  laps: Lap;
  position: Position;
  intervals: Interval;
  stints: Stint;
  pit: PitStop;
  weather: Weather;
  race_control: RaceControlMessage;
  team_radio: TeamRadio;
  session_result: SessionResult;
  championship_drivers: ChampionshipDriver;
  championship_teams: ChampionshipTeam;
}

type Params = Partial<
  Record<"year" | "session_key" | "meeting_key" | "driver_number" | "lap_number>" | "date>" | "date<", string | number>
>;

/** `date>` is OpenF1's inclusive "from" filter: `date>=X` is key `date>`, value `X`. */
export function query<K extends keyof EndpointRows>(
  endpoint: K,
  params: Params,
  signal?: AbortSignal,
): Promise<EndpointRows[K][]> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  return getJson(`/api/f1/${endpoint}?${qs}`, signal);
}

/** Circuit outline; circuits MultiViewer does not cover come from our own GPS-based set. */
export async function fetchTrackMap(circuitKey: number, year: number, signal?: AbortSignal): Promise<MultiViewerTrackData> {
  const own = (outlines as Record<string, MultiViewerTrackData>)[circuitKey];
  return own ?? getJson<MultiViewerTrackData>(`/api/multiviewer/circuits/${circuitKey}/${year}`, signal);
}

export const fetchLocations = (sessionKey: number, from: number, to: number) =>
  getJson<CompactLocations>(`/api/replay/location?session_key=${sessionKey}&from=${from}&to=${to}`);

export const fetchCarData = (sessionKey: number, driver: number, from: number, to: number) =>
  getJson<CompactCarData>(
    `/api/replay/car?session_key=${sessionKey}&driver_number=${driver}&from=${from}&to=${to}`,
  );

export interface LiveStatus {
  live: boolean;
  connected: boolean;
  session: Session | null;
  meetingName: string;
  totalLaps: number | null;
}

export const fetchLiveStatus = (signal?: AbortSignal) => getJson<LiveStatus>("/api/live", signal);

export const fetchLiveRows = (sessionKey: number, since: number, signal?: AbortSignal) =>
  getJson<LiveStatus & { sequence: number; rows: LiveRows }>(`/api/live?session=${sessionKey}&since=${since}`, signal);

export function describeError(error: unknown): string {
  const code = error instanceof ApiError ? error.code : "";
  switch (code) {
    case "archive_locked":
      return "OpenF1 closes its free archive while a session is running. Follow the live session instead, or come back about half an hour after it ends.";
    case "rate_limited":
      return "OpenF1's free tier allows 30 requests a minute and it is used up. Wait a minute and try again.";
    case "session_over":
      return "Live timing has moved on to another session.";
    case "offline":
      return "The dashboard server is not responding. Check your connection and try again.";
    default:
      return "OpenF1 could not be reached. Try again in a moment.";
  }
}
