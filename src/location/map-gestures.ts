export interface TouchPoint {
  pageX: number;
  pageY: number;
}

export function clampZoom(
  zoom: number,
  minZoom: number = 11,
  maxZoom: number = 17
): number {
  if (!Number.isFinite(zoom)) return minZoom;
  return Math.max(minZoom, Math.min(maxZoom, zoom));
}

export function getTouchDistance(a: TouchPoint, b: TouchPoint): number {
  return Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY);
}

/**
 * Computes next Web Mercator zoom level from a two-finger pinch ratio.
 * Doubling finger distance increases zoom by +1; halving decreases by -1.
 */
export function computePinchZoom(
  startZoom: number,
  startDistance: number,
  currentDistance: number,
  minZoom: number = 11,
  maxZoom: number = 17
): number {
  if (startDistance <= 0 || currentDistance <= 0) {
    return clampZoom(startZoom, minZoom, maxZoom);
  }
  const ratio = currentDistance / startDistance;
  const deltaZoom = Math.log2(ratio);
  return clampZoom(startZoom + deltaZoom, minZoom, maxZoom);
}
