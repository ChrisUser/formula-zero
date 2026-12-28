# FormulaZero architecture

## One clock

`src/stores/player.ts` owns a virtual clock (`currentTime()`). Replay and live mode are the same engine: live simply pins the clock eight seconds behind real time and keeps appending data.

- React state is refreshed four times a second with `Timeline.snapshot(time)`.
- The canvas reads the clock and positions directly at display refresh rate, outside React.

## Modules

| File | Responsibility |
|---|---|
| `src/lib/timeline.ts` | Pure. Indexes a session and answers "what was known at time t": order, gaps, completed laps, stints, pits, retirements, track status |
| `src/lib/telemetry.ts` | Streams GPS and car data in two-minute windows, preloads the next, interpolates |
| `src/lib/compact.ts` | Wire format for those windows |
| `src/lib/openf1.ts` | Browser API client and user-facing error messages |
| `src/lib/trackUtils.ts` | Rotation, projection, pan limits |
| `src/lib/server/openf1.ts` | Only gateway to OpenF1: rate limit, cache (expired entries serve as fallback), dedupe, retry |
| `src/lib/server/liveClient.ts` | One SignalR connection to Formula 1's public timing topics, started by `src/instrumentation.ts`, open only around sessions |
| `src/lib/liveFeed.ts` | Pure. Turns feed updates into the same rows OpenF1 returns, each with a sequence number |
| `src/lib/markPositions.ts` | Pure. Places cars from timing-loop crossings; learns where the loops are from completed laps |
| `src/data/lap-profiles.json` | Per circuit: share of lap time to position on the outline, measured from GPS |
| `src/lib/server/validate.ts` | Allowlist of endpoints, parameters and ranges |

## API routes

| Route | Notes |
|---|---|
| `/api/f1/<endpoint>` | Allowlisted OpenF1 endpoints. Requires `year`, `session_key` or `meeting_key` |
| `/api/replay/location`, `/api/replay/car` | `session_key`, `from`, `to` (epoch ms, at most 120 s); `car` also needs `driver_number` |
| `/api/multiviewer/circuits/<key>/<year>` | Circuit outline |
| `/api/live` | Is a session on; with `session` and `since`, the rows recorded after that sequence number |
| `/api/health` | Container health check |

Errors are `{ "error": "<code>" }`. Upstream messages are never forwarded.

## OpenF1 details worth knowing

- `date>=X` is sent as key `date>` with value `X`. Encoding the operator as `date>%3D` returns an empty result, not an error.
- Raw GPS and MultiViewer outlines share one coordinate system, in units of 10 cm.
- `drs` is `null` from 2026. `segments_*` entries can be `null`. Gaps can be strings such as `+1 LAP`.
- Position data starts about an hour before a race; the replay starts ten seconds before lap 1.
- While a session runs, free requests are refused.
- `Position.z` and `CarData.z` on the live feed, and the static archive, need an F1 TV subscription. They are deliberately not used.
