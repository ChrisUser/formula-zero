export interface Point {
  x: number;
  y: number;
}

export interface Viewport {
  width: number;
  height: number;
  padding: number;
}

export interface Transform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface TrackBounds {
  minCx: number;
  maxCx: number;
  minCy: number;
  maxCy: number;
}

export function computeTransform(
  points: Point[],
  viewport: Viewport,
): Transform {
  if (points.length === 0) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;
  const availW = viewport.width - 2 * viewport.padding;
  const availH = viewport.height - 2 * viewport.padding;

  const scale = Math.min(availW / rangeX, availH / rangeY);
  const offsetX = viewport.padding + (availW - rangeX * scale) / 2 - minX * scale;
  const offsetY = viewport.padding + (availH - rangeY * scale) / 2 - minY * scale;

  return { scale, offsetX, offsetY };
}

export function toCanvas(
  point: Point,
  transform: Transform,
): { cx: number; cy: number } {
  return {
    cx: point.x * transform.scale + transform.offsetX,
    cy: point.y * transform.scale + transform.offsetY,
  };
}

export function lerp(a: Point, b: Point, t: number): Point {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

// ---- MultiViewer track rotation ----

export function rotateTrackPoints(
  xCoords: number[],
  yCoords: number[],
  rotationDeg: number,
): Point[] {
  const count = Math.min(xCoords.length, yCoords.length);
  if (count === 0) return [];

  let cx = 0, cy = 0;
  for (let i = 0; i < count; i++) {
    cx += xCoords[i];
    cy += yCoords[i];
  }
  cx /= count;
  cy /= count;

  const angleDeg = rotationDeg + 90;
  const angleRad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  const points: Point[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const dx = xCoords[i] - cx;
    const dy = yCoords[i] - cy;
    points[i] = {
      x: dy * cos + dx * sin + cy,
      y: dx * cos - dy * sin + cx,
    };
  }
  return points;
}

// ---- Absolute-time lap timeline ----

export interface AbsoluteLapEntry {
  lapNumber: number;
  /** Absolute start time in ms */
  startMs: number;
  /** Absolute end time in ms (startMs + duration) */
  endMs: number;
}

/**
 * Build a timeline using absolute timestamps from each lap's date_start + lap_duration.
 * This keeps car dots perfectly in sync with all other timestamped data.
 */
export function buildDriverAbsoluteTimeline(
  driverLaps: Array<{
    lap_number: number;
    date_start: string;
    lap_duration: number | null;
  }>,
): AbsoluteLapEntry[] {
  return driverLaps
    .filter((l) => l.date_start && l.lap_duration != null && l.lap_duration > 0)
    .map((l) => {
      const startMs = new Date(l.date_start).getTime();
      return {
        lapNumber: l.lap_number,
        startMs,
        endMs: startMs + l.lap_duration! * 1000,
      };
    })
    .sort((a, b) => a.startMs - b.startMs);
}

/**
 * Get track progress (0–1) at an absolute virtual time.
 * Returns 0 when between laps (safety car, formation lap).
 */
export function getTrackProgressAtAbsoluteTime(
  timeline: AbsoluteLapEntry[],
  virtualTimeMs: number,
): number {
  if (timeline.length === 0) return 0;

  // Before first timed lap — at start/finish
  if (virtualTimeMs < timeline[0].startMs) return 0;

  // Find the lap in progress
  for (const entry of timeline) {
    if (virtualTimeMs >= entry.startMs && virtualTimeMs < entry.endMs) {
      return (virtualTimeMs - entry.startMs) / (entry.endMs - entry.startMs);
    }
  }

  // Between laps (gap) — find if we're between two consecutive entries
  for (let i = 0; i < timeline.length - 1; i++) {
    if (virtualTimeMs >= timeline[i].endMs && virtualTimeMs < timeline[i + 1].startMs) {
      return 0; // At start/finish line between laps
    }
  }

  // After last timed lap
  return 0.99;
}

/**
 * Get the current lap number at an absolute virtual time.
 */
export function getCurrentLapAtAbsoluteTime(
  timeline: AbsoluteLapEntry[],
  virtualTimeMs: number,
): number {
  if (timeline.length === 0) return 0;

  let currentLap = 0;
  for (const entry of timeline) {
    if (virtualTimeMs >= entry.startMs) {
      currentLap = entry.lapNumber;
    } else {
      break;
    }
  }
  return currentLap;
}

/**
 * Map a fractional lap progress (0–1) to a point on the track outline.
 */
export function getTrackPointAtProgress(
  trackPoints: Point[],
  progress: number,
): Point {
  if (trackPoints.length === 0) return { x: 0, y: 0 };
  if (trackPoints.length === 1) return trackPoints[0];

  const clampedProgress = Math.max(0, Math.min(progress, 0.999));
  const trackIndex = clampedProgress * (trackPoints.length - 1);
  const idx = Math.floor(trackIndex);
  const frac = trackIndex - idx;

  if (idx >= trackPoints.length - 1) return trackPoints[trackPoints.length - 1];
  return lerp(trackPoints[idx], trackPoints[idx + 1], frac);
}

// ---- Track bounds for pan clamping ----

export function computeTrackBounds(
  points: Point[],
  transform: Transform,
): TrackBounds {
  let minCx = Infinity, maxCx = -Infinity, minCy = Infinity, maxCy = -Infinity;
  for (const p of points) {
    const { cx, cy } = toCanvas(p, transform);
    if (cx < minCx) minCx = cx;
    if (cx > maxCx) maxCx = cx;
    if (cy < minCy) minCy = cy;
    if (cy > maxCy) maxCy = cy;
  }
  return { minCx, maxCx, minCy, maxCy };
}

export function clampPan(
  pan: { x: number; y: number },
  bounds: TrackBounds,
  viewport: { width: number; height: number },
  zoom: number,
): { x: number; y: number } {
  const margin = 0.2;
  const maxPanX = viewport.width * (1 - margin) - zoom * bounds.minCx;
  const minPanX = viewport.width * margin - zoom * bounds.maxCx;
  const maxPanY = viewport.height * (1 - margin) - zoom * bounds.minCy;
  const minPanY = viewport.height * margin - zoom * bounds.maxCy;

  return {
    x: Math.max(Math.min(pan.x, maxPanX), minPanX),
    y: Math.max(Math.min(pan.y, maxPanY), minPanY),
  };
}

// ---- Canvas drawing ----

export function drawTrackOutline(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  transform: Transform,
) {
  if (points.length < 2) return;

  ctx.beginPath();
  ctx.strokeStyle = "#333333";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const first = toCanvas(points[0], transform);
  ctx.moveTo(first.cx, first.cy);

  for (let i = 1; i < points.length; i++) {
    const p = toCanvas(points[i], transform);
    ctx.lineTo(p.cx, p.cy);
  }

  ctx.lineTo(first.cx, first.cy);
  ctx.stroke();
}

/**
 * Draw a car dot with an optional headshot image clipped to a circle.
 */
export function drawCarDot(
  ctx: CanvasRenderingContext2D,
  position: Point,
  transform: Transform,
  teamColor: string,
  label: string,
  isSelected: boolean,
  showLabel: boolean,
  headshotImage?: HTMLImageElement | null,
) {
  const { cx, cy } = toCanvas(position, transform);
  const radius = isSelected ? 14 : 10;

  // Team color ring
  if (isSelected) {
    ctx.shadowColor = teamColor;
    ctx.shadowBlur = 15;
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
  ctx.fillStyle = teamColor;
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;

  // Inner: headshot or team color fill
  if (headshotImage && headshotImage.complete && headshotImage.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    // Draw the image centered and covering the circle
    const imgSize = radius * 2;
    ctx.drawImage(headshotImage, cx - radius, cy - radius, imgSize, imgSize);
    ctx.restore();
  } else {
    // Solid dark inner circle with label initial
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#15151e";
    ctx.fill();

    ctx.font = `bold ${radius}px sans-serif`;
    ctx.fillStyle = teamColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label.charAt(0) + label.charAt(1), cx, cy);
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
  }

  // Label next to dot
  if (showLabel) {
    ctx.font = "bold 9px sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(0,0,0,0.9)";
    ctx.shadowBlur = 4;
    ctx.fillText(label, cx + radius + 5, cy + 3);
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
  }
}
