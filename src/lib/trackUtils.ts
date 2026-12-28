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

// ---- Track rotation ----

/**
 * Build the transform that turns raw circuit coordinates into the broadcast
 * orientation. GPS positions share the outline's coordinate system, so the same
 * function places both.
 */
export function createRotator(xs: number[], ys: number[], rotationDeg: number) {
  const count = Math.min(xs.length, ys.length) || 1;
  const cx = xs.slice(0, count).reduce((sum, v) => sum + v, 0) / count;
  const cy = ys.slice(0, count).reduce((sum, v) => sum + v, 0) / count;
  const angle = ((rotationDeg + 90) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return ({ x, y }: Point): Point => ({
    x: (y - cy) * cos + (x - cx) * sin + cy,
    y: (x - cx) * cos - (y - cy) * sin + cx,
  });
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

/**
 * Outline position for a share of lap time. `knots` are evenly spaced samples of
 * that relation measured on the real circuit; without them it is the identity.
 */
export function applyLapProfile(knots: number[] | undefined, share: number): number {
  if (!knots) return share;
  const at = Math.max(0, Math.min(1, share)) * (knots.length - 1);
  const i = Math.min(Math.floor(at), knots.length - 2);
  return knots[i] + (knots[i + 1] - knots[i]) * (at - i);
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
