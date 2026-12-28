import { CAR_STRIDE, type CompactCarData, type CompactLocations } from "./compact";
import { fetchCarData, fetchLocations } from "./openf1";
import { countUntil } from "./timeline";
import type { Point } from "./trackUtils";

export const CHUNK_MS = 120_000;
const MAX_CHUNKS = 24;
const RETRY_MS = 15_000;
/** Beyond this distance between samples the signal counts as lost. */
const MAX_GAP_MS = 2_500;

interface Track {
  t: number[];
  /** Flat rows of `width` values. */
  values: number[];
  width: number;
}

interface Chunk {
  state: "loading" | "ready" | "error";
  at: number;
  tracks: Map<number, Track>;
}

export interface CarSample {
  speed: number;
  rpm: number;
  gear: number;
  throttle: number;
  brake: number;
  drs: number | null;
}

function unpack(flat: number[], stride: number): Track {
  const track: Track = { t: [], values: [], width: stride - 1 };
  for (let i = 0; i < flat.length; i += stride) {
    if (flat[i] <= (track.t.at(-1) ?? 0)) continue;
    track.t.push(flat[i]);
    for (let k = 1; k < stride; k++) track.values.push(flat[i + k]);
  }
  return track;
}

/** Real GPS and car telemetry, streamed in two-minute windows around the clock. */
export class TelemetryStore {
  private locations = new Map<number, Chunk>();
  private cars = new Map<string, Chunk>();

  constructor(private sessionKey: number) {}

  /** Load the window containing `at` (and the next one, so playback never waits). */
  ensure(at: number, drivers: number[]) {
    const index = Math.floor(at / CHUNK_MS);
    const indexes = (at % CHUNK_MS) / CHUNK_MS > 0.4 ? [index, index + 1] : [index];
    for (const i of indexes) {
      this.load(this.locations, i, i, (from, to) =>
        fetchLocations(this.sessionKey, from, to).then((data: CompactLocations) =>
          Object.entries(data).map(([n, flat]) => [Number(n), flat, 3] as const)),
      );
      for (const driver of drivers) {
        this.load(this.cars, `${driver}:${i}`, i, (from, to) =>
          fetchCarData(this.sessionKey, driver, from, to).then((flat: CompactCarData) =>
            [[driver, flat, CAR_STRIDE] as const]),
        );
      }
    }
  }

  private load<K>(
    store: Map<K, Chunk>,
    key: K,
    index: number,
    fetcher: (from: number, to: number) => Promise<(readonly [number, number[], number])[]>,
  ) {
    const chunkStart = index * CHUNK_MS;
    const chunkEnd = chunkStart + CHUNK_MS;
    const now = Date.now();
    if (chunkStart >= now) return;

    let chunk = store.get(key);
    if (chunk) {
      if (chunk.state === "loading") return;
      if (chunk.state === "error" && now - chunk.at < RETRY_MS) return;
      if (chunk.state === "ready") return;
    } else {
      chunk = { state: "loading", at: now, tracks: new Map() };
      store.set(key, chunk);
      if (store.size > MAX_CHUNKS) store.delete(store.keys().next().value!);
    }

    const target = chunk;
    target.state = "loading";
    target.at = now;
    fetcher(chunkStart, chunkEnd).then(
      (rows) => {
        for (const [driver, flat, stride] of rows) {
          target.tracks.set(driver, unpack(flat, stride));
        }
        target.state = "ready";
      },
      () => { target.state = "error"; },
    );
  }

  /** Raw GPS position, linearly interpolated between samples. */
  position(driver: number, at: number): Point | null {
    const track = this.locations.get(Math.floor(at / CHUNK_MS))?.tracks.get(driver);
    if (!track) return null;
    const i = countUntil(track.t, at) - 1;
    const v = track.values;
    if (i < 0) return track.t[0] - at < MAX_GAP_MS ? { x: v[0], y: v[1] } : null;
    if (i + 1 >= track.t.length) {
      return at - track.t[i] < MAX_GAP_MS ? { x: v[i * 2], y: v[i * 2 + 1] } : null;
    }
    const span = track.t[i + 1] - track.t[i];
    if (span > MAX_GAP_MS) return null;
    const f = (at - track.t[i]) / span;
    return {
      x: v[i * 2] + (v[i * 2 + 2] - v[i * 2]) * f,
      y: v[i * 2 + 1] + (v[i * 2 + 3] - v[i * 2 + 1]) * f,
    };
  }

  car(driver: number, at: number): CarSample | null {
    const track = this.cars.get(`${driver}:${Math.floor(at / CHUNK_MS)}`)?.tracks.get(driver);
    if (!track) return null;
    const i = Math.max(0, countUntil(track.t, at) - 1);
    if (track.t.length === 0 || Math.abs(at - track.t[i]) > MAX_GAP_MS) return null;
    const [speed, rpm, gear, throttle, brake, drs] = track.values.slice(i * track.width, (i + 1) * track.width);
    return { speed, rpm, gear, throttle, brake, drs: drs < 0 ? null : drs };
  }

  carState(driver: number, at: number): Chunk["state"] | "idle" {
    return this.cars.get(`${driver}:${Math.floor(at / CHUNK_MS)}`)?.state ?? "idle";
  }
}
