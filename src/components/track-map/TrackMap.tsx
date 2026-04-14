"use client";

import { useRef, useEffect, useCallback, useState, useMemo } from "react";
import { useRaceStore } from "@/stores/raceStore";
import { useUIStore } from "@/stores/uiStore";
import {
  computeTransform, computeTrackBounds, clampPan,
  drawTrackOutline, drawCarDot, lerp,
  type Point, type Transform, type TrackBounds,
} from "@/lib/trackUtils";

function useHeadshotImages() {
  const { drivers } = useRaceStore();
  const imagesRef = useRef<Map<number, HTMLImageElement>>(new Map());
  useEffect(() => {
    drivers.forEach((driver) => {
      if (imagesRef.current.has(driver.driver_number)) return;
      if (!driver.headshot_url) return;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = driver.headshot_url;
      imagesRef.current.set(driver.driver_number, img);
    });
  }, [drivers]);
  return imagesRef;
}

/**
 * Time-based smooth interpolation for car positions.
 * Stores previous and current target per driver, interpolates over the
 * tick interval (100ms) so dots glide smoothly between updates at 60fps.
 */
function useSmoothPositions() {
  const { driverTrackPositions } = useRaceStore();
  const TICK_MS = 100; // replay tick interval

  // Per-driver: { prev, target, updateTime }
  const stateRef = useRef<Map<number, {
    prev: Point;
    target: Point;
    updateTime: number;
  }>>(new Map());

  // Detect when targets change
  const prevTargetsRef = useRef<Map<number, Point>>(new Map());

  const getSmoothed = useCallback((): Map<number, Point> => {
    const now = performance.now();
    const result = new Map<number, Point>();

    driverTrackPositions.forEach((target, driverNum) => {
      const entry = stateRef.current.get(driverNum);
      const prevTarget = prevTargetsRef.current.get(driverNum);

      // Detect if the target changed
      const targetChanged = !prevTarget || prevTarget.x !== target.x || prevTarget.y !== target.y;

      if (!entry) {
        // First time seeing this driver — snap
        stateRef.current.set(driverNum, { prev: target, target, updateTime: now });
        result.set(driverNum, target);
      } else if (targetChanged) {
        // New target arrived — start interpolating from current rendered pos
        const t = Math.min(1, (now - entry.updateTime) / TICK_MS);
        const currentRendered = lerp(entry.prev, entry.target, t);
        stateRef.current.set(driverNum, { prev: currentRendered, target, updateTime: now });
        result.set(driverNum, currentRendered);
      } else {
        // Same target, continue interpolating
        const t = Math.min(1, (now - entry.updateTime) / TICK_MS);
        result.set(driverNum, lerp(entry.prev, entry.target, t));
      }

      prevTargetsRef.current.set(driverNum, target);
    });

    return result;
  }, [driverTrackPositions]);

  return getSmoothed;
}

export function TrackMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const {
    mvTrackPoints, mvTrackLoaded, trackOutlinePoints,
    driverTrackPositions, drivers,
  } = useRaceStore();
  const { selectedDriverNumber, trackLabelsVisible, toggleTrackLabels } = useUIStore();

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const animFrameRef = useRef<number>(0);
  const canvasSizeRef = useRef({ w: 0, h: 0 });

  const headshotImages = useHeadshotImages();
  const getSmoothedPositions = useSmoothPositions();

  const trackPoints = useMemo(() => {
    if (mvTrackLoaded && mvTrackPoints.length > 0) return mvTrackPoints;
    const points = trackOutlinePoints.filter((p) => p.x !== 0 || p.y !== 0);
    if (points.length <= 2000) return points;
    const step = Math.ceil(points.length / 2000);
    return points.filter((_, i) => i % step === 0);
  }, [mvTrackPoints, mvTrackLoaded, trackOutlinePoints]);

  const viewport = useMemo(
    () => ({ width: size.width, height: size.height, padding: 40 }),
    [size],
  );

  const transform: Transform = useMemo(
    () => computeTransform(trackPoints, viewport),
    [trackPoints, viewport],
  );

  const trackBounds: TrackBounds | null = useMemo(
    () => trackPoints.length > 1 ? computeTrackBounds(trackPoints, transform) : null,
    [trackPoints, transform],
  );

  // ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Animation loop — only resize canvas buffer when container size changes (avoids flicker)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(size.width * dpr);
    const h = Math.round(size.height * dpr);
    if (canvasSizeRef.current.w !== w || canvasSizeRef.current.h !== h) {
      canvas.width = w;
      canvas.height = h;
      canvasSizeRef.current = { w, h };
    }
  }, [size]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0) {
      animFrameRef.current = requestAnimationFrame(draw);
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) { animFrameRef.current = requestAnimationFrame(draw); return; }

    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    if (trackPoints.length < 2) {
      ctx.fillStyle = "#67676d";
      ctx.font = "14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Waiting for track data...", size.width / 2, size.height / 2);
      animFrameRef.current = requestAnimationFrame(draw);
      return;
    }

    ctx.save();
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    drawTrackOutline(ctx, trackPoints, transform);

    // Get time-interpolated positions
    const smoothed = getSmoothedPositions();
    const driverList = Array.from(drivers.values());

    // Draw non-selected first, selected on top
    for (const driver of driverList) {
      if (driver.driver_number === selectedDriverNumber) continue;
      const pos = smoothed.get(driver.driver_number);
      if (!pos) continue;
      drawCarDot(ctx, pos, transform, `#${driver.team_colour}`, driver.name_acronym, false, trackLabelsVisible, headshotImages.current.get(driver.driver_number));
    }

    const selected = driverList.find((d) => d.driver_number === selectedDriverNumber);
    if (selected) {
      const pos = smoothed.get(selected.driver_number);
      if (pos) drawCarDot(ctx, pos, transform, `#${selected.team_colour}`, selected.name_acronym, true, true, headshotImages.current.get(selected.driver_number));
    }

    ctx.restore();
    animFrameRef.current = requestAnimationFrame(draw);
  }, [size, trackPoints, transform, drivers, selectedDriverNumber, trackLabelsVisible, zoom, pan, getSmoothedPositions, headshotImages]);

  useEffect(() => {
    animFrameRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [draw]);

  // Zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => Math.min(10, Math.max(0.5, z * (e.deltaY > 0 ? 0.95 : 1.05))));
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  }, [pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return;
    const newPan = {
      x: dragStart.current.panX + (e.clientX - dragStart.current.x),
      y: dragStart.current.panY + (e.clientY - dragStart.current.y),
    };
    setPan(trackBounds ? clampPan(newPan, trackBounds, size, zoom) : newPan);
  }, [isDragging, trackBounds, size, zoom]);

  const handleMouseUp = useCallback(() => setIsDragging(false), []);
  const resetView = useCallback(() => { setZoom(1); setPan({ x: 0, y: 0 }); }, []);

  return (
    <div ref={containerRef} className="relative w-full h-full rounded-lg border border-border bg-surface overflow-hidden">
      <canvas
        ref={canvasRef}
        className={`w-full h-full ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button onClick={resetView} className="w-7 h-7 bg-surface-elevated border border-border rounded text-xs text-text-secondary hover:text-text-primary transition-colors" title="Reset view">R</button>
        <button onClick={toggleTrackLabels} className={`w-7 h-7 border border-border rounded text-xs transition-colors ${trackLabelsVisible ? "bg-accent text-white" : "bg-surface-elevated text-text-secondary"}`} title="Toggle labels">L</button>
      </div>
      {zoom !== 1 && (
        <div className="absolute bottom-2 left-[170px] text-[9px] font-mono text-text-muted bg-surface/80 px-1.5 py-0.5 rounded">{zoom.toFixed(1)}x</div>
      )}
    </div>
  );
}
