# FormulaZero

![FormulaZero dashboard](./ui-dashboard.png)

Replay any Formula 1 session since 2023, or follow one live, in the browser. No account needed: real GPS car positions on the circuit, real telemetry, running order, tyre strategy, lap-time comparison, race control, team radio and championship impact, all driven by one scrubbable clock.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Zustand and Canvas. Self-hosted with Docker.

## Features

- **Replay without spoilers**: every panel shows only what was known at that moment. 1× to 20×, lap skipping, safety-car and red-flag bands on the scrubber.
- **Track map**: GPS positions (about 4 per second, interpolated), corner numbers, zoom, pan, pinch, tap a car to select it. If GPS is missing, positions are estimated from lap times and the map says so.
- **Running order**: gaps, tyres and age, sector colours, places gained since the start, retirements. Practice and qualifying rank by best lap.
- **Telemetry**: speed, gear, throttle, brake, engine speed. DRS is shown up to 2025; it no longer exists from 2026.
- **Analysis**: tyre stints, lap times of two drivers (chart or table), driver and team standings before and after the race.
- **Share a moment**: the link button copies `?session=…&t=…`.
- **Keyboard**: press `?` for the list.

## Live sessions

While a session runs the dashboard follows Formula 1's public live timing, over the same anonymous connection the official live-timing page uses. Order, gaps, laps, sectors, tyres, stops, race control and radio are live, and you can pause or go back.

- The server connects by itself when a session is about to start. Keep it running to have the session from lap 1; started later, it has data from that moment on.
- Without a login the feed has no GPS or pedal data. Cars are placed from the twenty or so timing loops each one crosses per lap. Checked against real GPS on a recorded race at Interlagos, the typical error was 5 m, and under 20 m nine times out of ten. Expect more on lap 1, in the pit lane.
- About half an hour later the full archive, GPS included, is available as a replay.

## Getting started

Requires Node 20.19 or newer (`.nvmrc` selects 24).

```bash
nvm use
npm install
npm run dev     # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Production build / server |
| `npm test` | Unit tests |
| `npm run lint` / `npm run typecheck` | Static checks |

## Docker

```bash
docker compose up --build
```

The container runs unprivileged, with all capabilities dropped and a health check on `/api/health`.

## Configuration

None is needed.

| Variable | Purpose |
|---|---|
| `LIVE_TIMING` | `off` never connects to the live timing service |
| `DNS_FALLBACK` | When the system cannot resolve the data services, the server asks an encrypted public resolver (Cloudflare, then Google) for those few host names. `off` disables it |

There is no login: anyone who can open the dashboard uses it, and the server's OpenF1 quota.

## Data and limits

- [OpenF1](https://openf1.org) free tier: 3 requests per second, 30 per minute. The server queues, deduplicates and caches requests; opening several sessions within a minute can still mean waiting.
- OpenF1 closes its free archive while a session is running. Seasons and sessions already opened stay available from the server's cache.
- Circuit outlines come from the MultiViewer API. Madrid and Kuala Lumpur, which it lacks, are traced from GPS. `node scripts/build-lap-profiles.mjs <year> [circuit_key ...]` adds new circuits.
- Formula 1's terms allow personal, non-commercial use of its data and forbid redistribution. Keep your instance private.
- Unofficial project, not associated with Formula 1.

Architecture: [SPECS.md](./SPECS.md).
