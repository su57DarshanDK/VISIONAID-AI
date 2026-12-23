import type { DepthMap } from './depthTypes';

/**
 * Normalizes a `DepthMap` into `[0, 1]` relative values solely for
 * developer visualization. Does NOT represent metric distance.
 */
export function normalizeDepthMapTo01(depthMap: DepthMap): Float32Array {
  const total = depthMap.width * depthMap.height;
  const out = new Float32Array(total);
  const range = depthMap.maxValue - depthMap.minValue;

  if (depthMap.validPixelCount === 0 || !Number.isFinite(range) || range <= 1e-6) {
    return out;
  }

  for (let i = 0; i < total; i++) {
    if (depthMap.validMask[i] === 1) {
      const value = depthMap.values[i] ?? 0;
      const norm = (value - depthMap.minValue) / range;
      out[i] = Math.min(1, Math.max(0, norm));
    }
  }
  return out;
}

/**
 * Maps a normalized relative depth value `[0, 1]` (higher = closer inverse
 * depth) into an RGBA color tuple for developer heatmap visualization.
 */
export function relativeDepthToRgb(
  normalized01: number,
  isValid: boolean,
): readonly [number, number, number] {
  if (!isValid || !Number.isFinite(normalized01)) {
    return [15, 23, 42]; // slate-900 for invalid/masked pixels
  }

  const t = Math.min(1, Math.max(0, normalized01));
  if (t < 0.5) {
    const k = t * 2;
    return [
      Math.round(12 + k * 20), // deep navy -> cyan
      Math.round(28 + k * 185),
      Math.round(74 + k * 164),
    ];
  }

  const k = (t - 0.5) * 2;
  return [
    Math.round(32 + k * 220), // cyan -> warm amber
    Math.round(213 - k * 25),
    Math.round(238 - k * 188),
  ];
}
