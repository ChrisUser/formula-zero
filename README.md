# FormulaZero

![FormulaZero dashboard](./ui-dashboard.png)

## Overview

FormulaZero is a real-time Formula 1 race visualization dashboard. During a Grand Prix weekend it streams live timing, car positions on an overhead track map, telemetry, tire strategy, weather, race-control messages and team radio — all in one dark-themed browser view.

Data is sourced from the free [OpenF1 API](https://openf1.org) and proxied through a Next.js API route that handles caching, request deduplication and rate-limit backoff. When no session is live, the app loads the most recent completed session as a static snapshot and shows a countdown to the next one.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Zustand and SWR. Rendered on HTML Canvas for smooth updates of 20 cars at ~4 Hz. Self-hosted via Docker — no Vercel, no serverless.

## Specs

Full feature breakdown, data models, polling strategy, color palette and implementation phases live in [SPECS.md](./SPECS.md).

## Getting Started

Install dependencies and run the dev server.

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## Commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Start the Next.js dev server on port 3000 with hot reload |
| `npm run build` | Create a production build |
| `npm run start` | Run the production build (requires `npm run build` first) |
| `npm run lint` | Run ESLint across the project |

## Docker

Run the full app in a container with Docker Compose:

```bash
docker compose up --build
```

The app will be available at [http://localhost:3000](http://localhost:3000). Use `docker compose down` to stop.

## Configuration

FormulaZero has no environment variables — the OpenF1 base URL is baked into the API proxy at [src/app/api/f1/[...endpoint]/route.ts](src/app/api/f1/[...endpoint]/route.ts). No `.env` file is required to run the app.
