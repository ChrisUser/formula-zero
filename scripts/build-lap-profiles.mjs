/**
 * Calibrates circuit outlines for positioning without GPS.
 *
 * For every circuit of a season it compares real GPS samples (free historical
 * OpenF1 data) with the share of lap time elapsed, and stores where on the
 * outline a car is after 0%, 2.5%, 5%... of its lap time.
 *
 * Circuits without a published outline get one traced from the fastest race lap.
 *
 *   node scripts/build-lap-profiles.mjs 2026 [circuit_key ...]
 */
import { readFileSync, writeFileSync } from "node:fs";

const YEAR = Number(process.argv[2] ?? new Date().getFullYear());
const OUT = new URL("../src/data/lap-profiles.json", import.meta.url);
const OUTLINES = new URL("../src/data/outlines.json", import.meta.url);
const ONLY = process.argv.slice(3).map(Number);
const KNOTS = 40;
const API = "https://api.openf1.org/v1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let last = 0;
async function json(url, throttle = true) {
  for (let attempt = 0; ; attempt++) {
    if (throttle) {
      await sleep(Math.max(0, last + 2_150 - Date.now())); // 30 requests a minute
      last = Date.now();
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
      throw new Error(`HTTP ${res.status}`);
    } catch (error) {
      if (attempt >= 4) throw error;
      await sleep(3_000 * (attempt + 1));
    }
  }
}

const median = (v) => v.sort((a, b) => a - b)[v.length >> 1];

/** Outline from GPS: samples are evenly spaced in time, so no profile is needed. */
async function trace(session) {
  const laps = (await json(`${API}/laps?session_key=${session.session_key}`)).filter((l) => l.lap_duration && l.date_start && !l.is_pit_out_lap);
  for (const lap of laps.sort((a, b) => a.lap_duration - b.lap_duration).slice(0, 5)) {
    const from = Date.parse(lap.date_start);
    const to = from + lap.lap_duration * 1000;
    const range = `date%3E=${new Date(from - 1000).toISOString()}&date%3C=${new Date(to + 1000).toISOString()}`;
    const rows = ((await json(`${API}/location?session_key=${session.session_key}&driver_number=${lap.driver_number}&${range}`)) ?? [])
      .filter((r) => r.x || r.y).map((r) => ({ t: Date.parse(r.date), x: r.x, y: r.y }));
    if (rows.length < lap.lap_duration * 3 || rows.some((r, i) => i && r.t - rows[i - 1].t > 1500)) continue;
    const at = (t) => {
      const i = Math.max(1, rows.findIndex((r) => r.t >= t));
      const f = (t - rows[i - 1].t) / (rows[i].t - rows[i - 1].t);
      return ["x", "y"].map((k) => Math.round(rows[i - 1][k] + (rows[i][k] - rows[i - 1][k]) * f));
    };
    const n = Math.round(lap.lap_duration * 4);
    const points = Array.from({ length: n }, (_, i) => at(from + ((to - from) * i) / n));
    outlines[session.circuit_key] = { name: session.circuit_short_name, x: points.map((p) => p[0]), y: points.map((p) => p[1]), rotation: 0, corners: [] };
    return null;
  }
  return null;
}

async function profile(session) {
  const map = await json(`https://api.multiviewer.app/api/v1/circuits/${session.circuit_key}/${session.year}`, false);
  if (!map?.x?.length) return trace(session);
  const n = map.x.length;
  const laps = (await json(`${API}/laps?session_key=${session.session_key}`)).filter((l) => l.lap_duration && l.date_start && !l.is_pit_out_lap);
  const pace = median(laps.map((l) => l.lap_duration));
  const normal = laps.filter((l) => l.lap_duration < pace * 1.04);
  const starts = normal.map((l) => Date.parse(l.date_start)).sort((a, b) => a - b);

  const samples = Array.from({ length: KNOTS }, () => []);
  for (const at of [0.35, 0.7]) {
    const from = starts[Math.floor(starts.length * at)];
    const range = `date%3E=${new Date(from).toISOString()}&date%3C=${new Date(from + 75_000).toISOString()}`;
    const cars = Map.groupBy((await json(`${API}/location?session_key=${session.session_key}&${range}`)) ?? [], (r) => r.driver_number);
    for (const lap of normal) {
      const start = Date.parse(lap.date_start);
      if (start > from + 75_000 || start + lap.lap_duration * 1000 < from) continue;
      for (const row of cars.get(lap.driver_number) ?? []) {
        const f = (Date.parse(row.date) - start) / (lap.lap_duration * 1000);
        if (f < 0 || f >= 1 || (!row.x && !row.y)) continue;
        // Search near the expected point only: tracks can run beside themselves.
        let best = { d: Infinity, i: 0 };
        for (let i = Math.floor((f - 0.1) * n); i < (f + 0.1) * n; i++) {
          const k = ((i % n) + n) % n;
          const d = (map.x[k] - row.x) ** 2 + (map.y[k] - row.y) ** 2;
          if (d < best.d) best = { d, i };
        }
        // Further than 25 m from the outline: pit lane or run-off.
        if (best.d < 250 ** 2) samples[Math.floor(f * KNOTS)].push(best.i / n - f);
      }
    }
  }
  const counts = samples.map((s) => s.length);
  if (Math.min(...counts) < 8) { console.log("  bins", counts.join(" ")); return null; }
  const offsets = samples.map(median);
  // offsets[k] belongs to the middle of bin k; resample at the knots and keep it increasing.
  let previous = 0;
  const knots = Array.from({ length: KNOTS + 1 }, (_, k) => {
    if (k === 0 || k === KNOTS) return k / KNOTS;
    previous = Math.max(previous + 1e-4, k / KNOTS + (offsets[k - 1] + offsets[k]) / 2);
    return Math.round(Math.min(previous, 1) * 1e4) / 1e4;
  });
  return { name: session.circuit_short_name, season: session.year, knots, samples: counts.reduce((a, b) => a + b) };
}

let outlines = {};
try { outlines = JSON.parse(readFileSync(OUTLINES, "utf8")); } catch { /* first run */ }
let result = {};
try { result = JSON.parse(readFileSync(OUT, "utf8")); } catch { /* first run */ }
const races = (await json(`${API}/sessions?year=${YEAR}&session_name=Race`)).filter((s) => !s.is_cancelled && Date.parse(s.date_end) < Date.now() && (!ONLY.length || ONLY.includes(s.circuit_key)));
for (const race of races) {
  try {
    const p = await profile(race);
    if (p) result[race.circuit_key] = p;
    console.log(race.circuit_short_name, outlines[race.circuit_key] ? "traced from GPS" : p ? `${p.samples} samples, largest shift ${Math.max(...p.knots.map((v, i) => Math.abs(v - i / KNOTS))).toFixed(3)}` : "not enough data");
  } catch (error) {
    console.log(race.circuit_short_name, "failed:", error.message);
  }
}
writeFileSync(OUTLINES, `${JSON.stringify(outlines)}\n`);
writeFileSync(OUT, `{\n${Object.entries(result).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`);
