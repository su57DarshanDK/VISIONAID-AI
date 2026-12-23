import type { DepthConfidenceReport, DepthMap } from './depthTypes';

export const DEFAULT_MAX_DEPTH_STALENESS_MS = 2500;
export const DEFAULT_MIN_VALID_PIXEL_RATIO = 0.8;

export interface DepthConfidenceOptions {
  readonly nowMs?: number;
  readonly maxStalenessMs?: number;
  readonly minValidPixelRatio?: number;
}

/**
 * Evaluates valid-pixel coverage, relative depth dynamic range, and temporal
 * staleness to produce an honest `[0, 1]` reliability indicator.
 */
export function estimateDepthConfidence(
  depthMap: DepthMap,
  options: DepthConfidenceOptions = {},
): DepthConfidenceReport {
  const nowMs = options.nowMs ?? depthMap.timestampMs;
  const maxStalenessMs = options.maxStalenessMs ?? DEFAULT_MAX_DEPTH_STALENESS_MS;
  const minValidPixelRatio = options.minValidPixelRatio ?? DEFAULT_MIN_VALID_PIXEL_RATIO;

  const totalPixels = depthMap.width * depthMap.height;
  const validPixelRatio = totalPixels > 0 ? depthMap.validPixelCount / totalPixels : 0;
  const stalenessMs = Math.max(0, nowMs - depthMap.timestampMs);
  const isStale = stalenessMs > maxStalenessMs;

  const rawRange = depthMap.maxValue - depthMap.minValue;
  const normalizedSpread =
    depthMap.validPixelCount > 0 && Number.isFinite(rawRange) && rawRange > 0
      ? Math.min(1, rawRange / Math.max(1, Math.abs(depthMap.maxValue)))
      : 0;

  const reasons: string[] = [];
  if (validPixelRatio < minValidPixelRatio) {
    reasons.push(`Low valid pixel coverage (${Math.round(validPixelRatio * 100)}%).`);
  }
  if (rawRange <= 1e-4) {
    reasons.push('Flat/degenerate relative depth distribution.');
  }
  if (isStale) {
    reasons.push(`Depth map is stale (${Math.round(stalenessMs)} ms old).`);
  }

  let score = validPixelRatio * 0.65 + normalizedSpread * 0.35;
  if (rawRange <= 1e-4) {
    score *= 0.25;
  }
  if (isStale) {
    score *= 0.3;
  }
  score = Math.min(1, Math.max(0, score));

  return {
    score,
    validPixelRatio,
    normalizedSpread,
    stalenessMs,
    isStale,
    isLowConfidence: isStale || validPixelRatio < minValidPixelRatio || rawRange <= 1e-4,
    reasons,
  };
}
