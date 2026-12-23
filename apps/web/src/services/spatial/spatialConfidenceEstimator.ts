import type { DepthMap } from '../depth/depthTypes';
import type {
  DepthQualityStatus,
  DepthRegionSample,
  SpatialAssociationConfig,
  SpatialConfidenceEvaluation,
} from './spatialTypes';

export interface SpatialConfidenceInput {
  readonly sample: DepthRegionSample;
  readonly depthMap: DepthMap;
  readonly freshnessMs: number;
  readonly timestampDeltaMs: number;
  readonly config: SpatialAssociationConfig;
}

/**
 * Evaluates relative-depth sampling quality and temporal alignment.
 *
 * Strictly separate from object detector confidence and does NOT represent
 * a probability of physical metric distance accuracy.
 */
export function evaluateSpatialConfidence(
  input: SpatialConfidenceInput,
): SpatialConfidenceEvaluation {
  const { sample, depthMap, freshnessMs, timestampDeltaMs, config } = input;
  const reasons: string[] = [];

  const isStale = freshnessMs > config.maxDepthStalenessMs;
  const isTimestampMismatched = timestampDeltaMs > config.maxTimestampDeltaMs;

  if (isStale) {
    reasons.push(`Depth map stale (${Math.round(freshnessMs)} ms old).`);
  }
  if (isTimestampMismatched) {
    reasons.push(`Detection/depth timestamp gap too large (${Math.round(timestampDeltaMs)} ms).`);
  }

  const mapRange = depthMap.maxValue - depthMap.minValue;
  const hasDynamicRange = Number.isFinite(mapRange) && mapRange > 1e-4;
  const iqrRatio =
    sample.iqr !== null && hasDynamicRange ? Math.min(1, Math.max(0, sample.iqr / mapRange)) : 0;

  if (!hasDynamicRange) {
    reasons.push('Depth map has flat/degenerate relative range.');
  }

  if (sample.validPixelCount === 0 || sample.median === null) {
    reasons.push('No valid finite depth pixels inside object ROI.');
  } else {
    if (sample.validPixelCount < config.minValidPixelCount) {
      reasons.push(
        `Insufficient valid samples (${sample.validPixelCount} < ${config.minValidPixelCount}).`,
      );
    }
    if (sample.validPixelRatio < config.minValidPixelRatio) {
      reasons.push(`Low valid pixel ratio (${Math.round(sample.validPixelRatio * 100)}%).`);
    }
    if (iqrRatio > config.maxIqrRatio) {
      reasons.push(`High depth spread inside ROI (IQR ratio ${Math.round(iqrRatio * 100)}%).`);
    }
  }

  let status: DepthQualityStatus;
  if (isStale || isTimestampMismatched) {
    status = 'STALE';
  } else if (sample.validPixelCount === 0 || sample.median === null) {
    status = 'UNAVAILABLE';
  } else if (
    sample.validPixelCount < config.minValidPixelCount ||
    sample.validPixelRatio < config.minValidPixelRatio
  ) {
    status = 'INSUFFICIENT_SAMPLES';
  } else if (iqrRatio > config.maxIqrRatio || !hasDynamicRange) {
    status = 'LOW_CONFIDENCE';
  } else {
    status = 'GOOD';
  }

  // Bounded [0, 1] sampling/freshness quality score (NOT physical distance accuracy).
  if (status === 'UNAVAILABLE') {
    return {
      status,
      depthConfidence: 0,
      iqrRatio,
      isStale,
      isTimestampMismatched,
      reasons,
    };
  }

  const countScore = Math.min(
    1,
    sample.validPixelCount / Math.max(1, config.minValidPixelCount * 2),
  );
  const consistencyScore = Math.max(0, 1 - iqrRatio);
  let confidence = sample.validPixelRatio * 0.45 + consistencyScore * 0.35 + countScore * 0.2;

  if (!hasDynamicRange) {
    confidence *= 0.25;
  }
  if (status === 'STALE') {
    confidence *= 0.2;
  } else if (status === 'INSUFFICIENT_SAMPLES') {
    confidence *= 0.5;
  } else if (status === 'LOW_CONFIDENCE') {
    confidence *= 0.65;
  }

  return {
    status,
    depthConfidence: Math.min(1, Math.max(0, confidence)),
    iqrRatio,
    isStale,
    isTimestampMismatched,
    reasons,
  };
}
