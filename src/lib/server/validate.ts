/** Endpoints the browser may reach, with cache lifetimes in seconds. */
export const ENDPOINTS: Record<string, number> = {
  meetings: 600,
  sessions: 600,
  drivers: 600,
  laps: 4,
  position: 4,
  intervals: 4,
  stints: 10,
  pit: 10,
  weather: 15,
  race_control: 4,
  team_radio: 10,
  session_result: 60,
  championship_drivers: 60,
  championship_teams: 60,
};

export class BadRequest extends Error {}

const INTEGER = /^\d{1,10}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|\+00:00)?$/;

/**
 * OpenF1 puts the operator in the parameter name: `date>=X` travels as the key
 * `date>` with value `X`, and is inclusive.
 */
const PARAMS: Record<string, RegExp> = {
  year: /^20\d{2}$/,
  session_key: INTEGER,
  meeting_key: INTEGER,
  driver_number: /^\d{1,2}$/,
  "lap_number>": /^\d{1,3}$/,
  "date>": ISO_DATE,
  "date<": ISO_DATE,
};

/** Validate and canonicalise a query so equal requests share a cache entry. */
export function validateQuery(params: URLSearchParams, scopes = ["year", "session_key", "meeting_key"]): string {
  const clean = new URLSearchParams();
  for (const [key, value] of [...params].sort(([a], [b]) => a.localeCompare(b))) {
    const rule = Object.hasOwn(PARAMS, key) ? PARAMS[key] : undefined;
    if (!rule || !rule.test(value) || clean.has(key)) throw new BadRequest("invalid_parameter");
    clean.set(key, value);
  }
  if (!scopes.some((k) => clean.has(k))) {
    throw new BadRequest("missing_scope");
  }
  return clean.toString();
}

export const MAX_RANGE_MS = 120_000;

export interface TelemetryRange {
  sessionKey: string;
  from: number;
  to: number;
  driver?: string;
}

/** Validate a telemetry window: these endpoints are heavy, so it is bounded. */
export function validateRange(params: URLSearchParams, needsDriver: boolean): TelemetryRange {
  const sessionKey = params.get("session_key") ?? "";
  const from = Number(params.get("from"));
  const to = Number(params.get("to"));
  const driver = params.get("driver_number") ?? undefined;
  const valid =
    INTEGER.test(sessionKey) &&
    Number.isSafeInteger(from) &&
    Number.isSafeInteger(to) &&
    from > Date.UTC(2023, 0, 1) &&
    to > from &&
    to - from <= MAX_RANGE_MS &&
    from < Date.now() &&
    (needsDriver ? driver !== undefined && /^\d{1,2}$/.test(driver) : driver === undefined);
  if (!valid) throw new BadRequest("invalid_range");
  return { sessionKey, from, to, driver };
}
