import type { Mark } from "./liveFeed";
import { countUntil } from "./timeline";

interface Track {
  t: number[];
  /** Laps covered at each mark, as a share of lap time */
  progress: number[];
  lap: number[];
  done: number[];
  total: number[];
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

/**
 * Places cars without GPS. Every car crosses about twenty timing loops per lap
 * and the feed reports each crossing. What share of the lap *time* has passed at
 * each loop is learned from completed laps; circuit outlines are sampled at a
 * constant time step, so that share is also a position along the outline.
 */
export class MarkPositions {
  private tracks = new Map<number, Track>();
  private shares = new Map<string, number>();
  private lapMs = 90_000;

  rebuild(marks: Mark[]) {
    const byDriver = new Map<number, Mark[]>();
    for (const mark of marks) {
      const own = byDriver.get(mark.driver_number);
      if (own) own.push(mark);
      else byDriver.set(mark.driver_number, [mark]);
    }

    const samples = new Map<string, number[]>();
    const lapTimes: number[] = [];
    this.tracks.clear();
    for (const [driver, list] of byDriver) {
      list.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
      let start: { t: number; lap: number } | null = null;
      let pending: { key: string; t: number }[] = [];
      for (const mark of list) {
        const t = Date.parse(mark.date);
        if (mark.done === 0) {
          if (start && mark.lap === start.lap + 1) {
            const duration = t - start.t;
            lapTimes.push(duration);
            for (const p of pending) {
              const values = samples.get(p.key);
              const share = (p.t - start.t) / duration;
              if (values) values.push(share);
              else samples.set(p.key, [share]);
            }
          }
          start = { t, lap: mark.lap };
          pending = [];
        } else {
          pending.push({ key: `${mark.done}/${mark.total}`, t });
        }
      }
      this.tracks.set(driver, { t: list.map((m) => Date.parse(m.date)), progress: [], lap: list.map((m) => m.lap), done: list.map((m) => m.done), total: list.map((m) => m.total) });
    }
    if (lapTimes.length) this.lapMs = median(lapTimes);
    this.shares = new Map([...samples].map(([key, values]) => [key, median(values)]));

    for (const track of this.tracks.values()) {
      let previous = 0;
      track.progress = track.t.map((_, i) => {
        const share = track.done[i] === 0 ? 0 : (this.shares.get(`${track.done[i]}/${track.total[i]}`) ?? track.done[i] / track.total[i]);
        previous = Math.max(previous, track.lap[i] - 1 + share);
        return previous;
      });
    }
  }

  /** Share of the current lap (0–1), or null when the car has not been seen. */
  at(driver: number, time: number): number | null {
    const track = this.tracks.get(driver);
    if (!track) return null;
    const i = countUntil(track.t, time) - 1;
    if (i < 0) return null;
    const from = track.progress[i];
    let progress: number;
    if (i + 1 < track.t.length) {
      progress = from + ((track.progress[i + 1] - from) * (time - track.t[i])) / (track.t[i + 1] - track.t[i] || 1);
    } else {
      // Next crossing not reported yet: move at normal pace, but never past it.
      const total = track.total[i] === 1 ? 20 : track.total[i];
      const next = track.done[i] + 1;
      const share = next >= total ? 1 : (this.shares.get(`${next}/${track.total[i]}`) ?? next / total);
      const limit = Math.max(from, track.lap[i] - 1 + share - 0.002);
      progress = Math.min(limit, from + (time - track.t[i]) / this.lapMs);
    }
    return progress % 1;
  }
}
