"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconButton } from "@/components/icons";
import { WeatherWidget } from "@/components/weather/WeatherWidget";
import { STATUS, teamColor } from "@/lib/constants";
import { clampPan, computeTrackBounds, computeTransform, toCanvas, type Point } from "@/lib/trackUtils";
import { carDot, currentTime, usePlayer } from "@/stores/player";
import { useUIStore } from "@/stores/uiStore";
import type { Driver } from "@/types/f1";

const HOME = { zoom: 1, x: 0, y: 0 };

function useHeadshots(drivers: Driver[]) {
  const images = useRef(new Map<number, HTMLImageElement>());
  useEffect(() => {
    for (const d of drivers) {
      if (!d.headshot_url || images.current.has(d.driver_number)) continue;
      const img = new Image();
      img.src = d.headshot_url;
      images.current.set(d.driver_number, img);
    }
  }, [drivers]);
  return images;
}

export function TrackMap() {
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const track = usePlayer((s) => s.track);
  const status = usePlayer((s) => s.snapshot?.status ?? "clear");
  const leaderLap = usePlayer((s) => s.snapshot?.leaderLap ?? 0);
  const { totalLaps, isRace, live } = usePlayer();
  const { trackLabelsVisible, toggleTrackLabels } = useUIStore();
  const driverKey = usePlayer((s) => s.session?.session_key);
  const drivers = useMemo(
    () => (driverKey ? (usePlayer.getState().snapshot?.drivers.map((d) => d.driver) ?? []) : []),
    [driverKey],
  );
  const headshots = useHeadshots(drivers);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState(HOME);
  const [fullscreen, setFullscreen] = useState(false);
  const [allGps, setAllGps] = useState(true);
  /** Screen position of every car in the last frame, for hit testing. */
  const hits = useRef(new Map<number, Point>());
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ moved: boolean; distance: number }>({ moved: false, distance: 0 });

  const transform = useMemo(
    () => computeTransform(track?.outline ?? [], {
      // Keep the circuit clear of the button column on the right.
      width: size.width - 44, height: size.height, padding: size.width < 500 ? 28 : 52,
    }),
    [track, size],
  );
  const bounds = useMemo(() => (track ? computeTrackBounds(track.outline, transform) : null), [track, transform]);

  const zoomAt = useCallback((factor: number, at?: Point) => {
    setView((v) => {
      const zoom = Math.min(10, Math.max(1, v.zoom * factor));
      if (zoom === 1) return HOME;
      const c = at ?? { x: size.width / 2, y: size.height / 2 };
      const pan = { x: c.x - ((c.x - v.x) * zoom) / v.zoom, y: c.y - ((c.y - v.y) * zoom) / v.zoom };
      return { zoom, ...(bounds ? clampPan(pan, bounds, size, zoom) : pan) };
    });
  }, [bounds, size]);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }));
    observer.observe(el);
    const onFullscreen = () => setFullscreen(document.fullscreenElement === el);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => { observer.disconnect(); document.removeEventListener("fullscreenchange", onFullscreen); };
  }, []);

  // React attaches wheel listeners as passive, which would let the page scroll.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.002), { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !track || size.width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(size.width * dpr);
    el.height = Math.round(size.height * dpr);
    const font = getComputedStyle(el).fontFamily;
    const styles = getComputedStyle(document.documentElement);
    const token = (name: string) => styles.getPropertyValue(name).trim();
    const [ink, muted, surface, asphalt] = ["--color-text-primary", "--color-text-muted", "--color-surface", "--color-track"].map(token);
    const screen = (p: Point) => {
      const { cx, cy } = toCanvas(p, transform);
      return { x: cx * view.zoom + view.x, y: cy * view.zoom + view.y };
    };

    const outline = new Path2D();
    track.outline.forEach((p, i) => { const s = screen(p); if (i) outline.lineTo(s.x, s.y); else outline.moveTo(s.x, s.y); });
    outline.closePath();
    const center = screen({
      x: track.outline.reduce((a, p) => a + p.x, 0) / track.outline.length,
      y: track.outline.reduce((a, p) => a + p.y, 0) / track.outline.length,
    });
    const [s0, s1] = [screen(track.outline[0]), screen(track.outline[2] ?? track.outline[1])];
    let frame = 0;
    let lastGps = true;

    const draw = () => {
      frame = requestAnimationFrame(draw);
      const at = currentTime();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);
      ctx.lineJoin = "round";
      ctx.strokeStyle = status === "clear" || status === "finished" ? asphalt : STATUS[status].color;
      ctx.lineWidth = 9;
      ctx.stroke(outline);
      ctx.strokeStyle = asphalt;
      ctx.lineWidth = 5;
      ctx.stroke(outline);

      // Start/finish line, perpendicular to the first metres of the lap.
      const angle = Math.atan2(s1.y - s0.y, s1.x - s0.x) + Math.PI / 2;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s0.x - Math.cos(angle) * 9, s0.y - Math.sin(angle) * 9);
      ctx.lineTo(s0.x + Math.cos(angle) * 9, s0.y + Math.sin(angle) * 9);
      ctx.stroke();

      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.font = `10px ${font}`;
      ctx.fillStyle = muted;
      for (const corner of track.corners) {
        const p = screen(corner.point);
        const d = Math.hypot(p.x - center.x, p.y - center.y) || 1;
        ctx.fillText(corner.label, p.x + ((p.x - center.x) / d) * 16, p.y + ((p.y - center.y) / d) * 16);
      }

      const { selectedDriverNumber, trackLabelsVisible: labels } = useUIStore.getState();
      const retired = new Set(usePlayer.getState().snapshot?.drivers.filter((d) => d.retired).map((d) => d.driver.driver_number));
      const order = drivers.toSorted((a, b) => Number(a.driver_number === selectedDriverNumber) - Number(b.driver_number === selectedDriverNumber));
      const taken: { x: number; y: number }[] = [];
      let gps = true;
      hits.current.clear();

      for (const driver of order) {
        if (retired.has(driver.driver_number)) continue;
        const dot = carDot(driver.driver_number, at);
        if (!dot) continue;
        gps &&= dot.gps;
        const p = screen(dot.point);
        hits.current.set(driver.driver_number, p);
        const selected = driver.driver_number === selectedDriverNumber;
        const radius = selected ? 14 : 9;
        const circle = (r: number, fill: string) => { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
        if (selected) circle(radius + 4.5, ink);
        circle(radius + 2.5, surface);
        circle(radius + (selected ? 2 : 1), teamColor(driver.team_colour));
        const img = headshots.current.get(driver.driver_number);
        if (img?.complete && img.naturalWidth) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius - 0.5, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, p.x - radius, p.y - radius, radius * 2, radius * 2);
          ctx.restore();
        } else {
          ctx.font = `700 ${radius}px ${font}`;
          ctx.fillStyle = surface;
          ctx.fillText(String(driver.driver_number), p.x, p.y);
        }
        // In a pack, skip labels that would overprint a neighbour's.
        const lx = p.x + radius + 6;
        const free = !taken.some((t) => Math.abs(t.x - lx) < 28 && Math.abs(t.y - p.y) < 12);
        if (selected || (labels && free)) {
          taken.push({ x: lx, y: p.y });
          ctx.font = `600 ${selected ? 13 : 11}px ${font}`;
          ctx.textAlign = "left";
          ctx.lineWidth = 4;
          ctx.strokeStyle = surface;
          ctx.strokeText(driver.name_acronym, lx, p.y);
          ctx.fillStyle = ink;
          ctx.fillText(driver.name_acronym, lx, p.y);
          ctx.textAlign = "center";
        }
      }
      if (gps !== lastGps) { lastGps = gps; setAllGps(gps); }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [track, size, transform, view, drivers, headshots, status]);

  const local = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pointers.current.size === 0) gesture.current.moved = false;
    pointers.current.set(e.pointerId, local(e));
    gesture.current.distance = spread();
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const now = local(e);
    const [dx, dy] = [now.x - before.x, now.y - before.y];
    if (!gesture.current.moved && Math.hypot(dx, dy) < 4) return;
    gesture.current.moved = true;
    pointers.current.set(e.pointerId, now);
    if (pointers.current.size > 1) {
      const distance = spread();
      if (gesture.current.distance) zoomAt(distance / gesture.current.distance, now);
      gesture.current.distance = distance;
    } else {
      setView((v) => ({ zoom: v.zoom, ...(bounds ? clampPan({ x: v.x + dx, y: v.y + dy }, bounds, size, v.zoom) : { x: v.x + dx, y: v.y + dy }) }));
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    gesture.current.distance = 0;
    if (gesture.current.moved || e.type !== "pointerup") return;
    const p = local(e);
    let nearest: { driver: number; d: number } | null = null;
    hits.current.forEach((h, driver) => {
      const d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d < 24 && d < (nearest?.d ?? Infinity)) nearest = { driver, d };
    });
    const { selectedDriverNumber, selectDriver } = useUIStore.getState();
    const hit = (nearest as { driver: number } | null)?.driver ?? null;
    selectDriver(hit === selectedDriverNumber ? null : hit);
  };

  return (
    <section ref={container} aria-label="Track map" className="relative h-full overflow-hidden rounded-lg border border-border bg-surface">
      <canvas
        ref={canvas} role="img" aria-label="Car positions on the circuit. The running order lists the same drivers."
        className="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      />
      {!track && <p className="absolute inset-0 flex items-center justify-center px-8 text-center text-xs text-text-muted">No track map is available for this circuit. Timing still works.</p>}

      <div className="pointer-events-none absolute left-3 top-3 space-y-1">
        {isRace && leaderLap > 0 && (
          <p className="text-2xl font-semibold leading-none">Lap {leaderLap}{totalLaps >= leaderLap && <span className="text-sm font-normal text-text-muted"> of {totalLaps}</span>}</p>
        )}
        {status !== "clear" && (
          <p className="inline-block rounded px-2 py-0.5 text-xs font-bold text-background" style={{ backgroundColor: STATUS[status].color }}>{STATUS[status].label}</p>
        )}
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 right-14 space-y-1">
        {track && (live || !allGps) && (
          <p className="text-[11px] text-text-muted">
            {live ? "Positions from the timing loops around the track, not GPS." : "Some positions are estimated from lap times until GPS data loads."}
          </p>
        )}
        <WeatherWidget />
      </div>
      <div className="absolute right-3 top-3 flex flex-col gap-1">
        <IconButton icon="plus" label="Zoom in" onClick={() => zoomAt(1.4)} />
        <IconButton icon="minus" label="Zoom out" onClick={() => zoomAt(1 / 1.4)} />
        {view.zoom > 1 && <IconButton icon="reset" label="Reset view" onClick={() => setView(HOME)} />}
        <IconButton icon="tag" label="Driver labels (L)" pressed={trackLabelsVisible} onClick={toggleTrackLabels} />
        <IconButton
          icon={fullscreen ? "collapse" : "expand"} label={fullscreen ? "Exit full screen" : "Full screen"}
          onClick={() => { (fullscreen ? document.exitFullscreen() : container.current?.requestFullscreen())?.catch(() => {}); }}
        />
      </div>
    </section>
  );
}
