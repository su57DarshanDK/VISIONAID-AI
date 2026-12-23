import type { ObjectSpatialEstimate } from '../spatial/spatialTypes';
import { predictCalibratedDistanceMeters } from './calibrationModel';
import { checkProfileCompatibility } from './calibrationProfile';
import type {
  CalibrationProfile,
  CameraConfiguration,
  DistanceRejectionReason,
  MetricDistanceEstimate,
} from './calibrationTypes';

export interface MetricEstimationOptions {
  readonly maxDepthStalenessMs?: number;
  readonly maxTimestampDeltaMs?: number;
  readonly nowMs?: number;
}

const DEFAULT_MAX_STALENESS_MS = 2500;
const DEFAULT_MAX_DELTA_MS = 1500;

/**
 * Estimates an approximate metric distance from an `ObjectSpatialEstimate`
 * ONLY when a valid, compatible calibration profile exists and all quality,
 * freshness, and in-range checks pass.
 *
 * Returns `estimatedDistanceMeters: null` with explicit rejection reasons
 * whenever reliability criteria are not met. Never invents distance numbers.
 */
export function estimateMetricDistance(
  estimate: ObjectSpatialEstimate,
  profile: CalibrationProfile | null,
  activeCamera: CameraConfiguration,
  options: MetricEstimationOptions = {},
): MetricDistanceEstimate {
  const nowMs = options.nowMs ?? Math.max(estimate.detectionTimestampMs, estimate.depthTimestampMs);
  const maxStalenessMs = options.maxDepthStalenessMs ?? DEFAULT_MAX_STALENESS_MS;
  const maxDeltaMs = options.maxTimestampDeltaMs ?? DEFAULT_MAX_DELTA_MS;

  const compat = checkProfileCompatibility(profile, activeCamera);
  const rejectionReasons: DistanceRejectionReason[] = [...compat.reasons];
  const details: string[] = [...compat.details];

  const freshnessMs = Math.max(0, nowMs - estimate.depthTimestampMs);
  if (estimate.qualityStatus === 'STALE' || freshnessMs > maxStalenessMs) {
    if (!rejectionReasons.includes('STALE_DEPTH')) {
      rejectionReasons.push('STALE_DEPTH');
    }
    details.push(`Depth estimate is stale (${Math.round(freshnessMs)} ms).`);
  }

  if (estimate.timestampDeltaMs > maxDeltaMs) {
    rejectionReasons.push('TIMESTAMP_MISMATCH');
    details.push(
      `Detection/depth timestamp delta too large (${Math.round(estimate.timestampDeltaMs)} ms).`,
    );
  }

  if (estimate.qualityStatus === 'INSUFFICIENT_SAMPLES') {
    rejectionReasons.push('INSUFFICIENT_SAMPLES');
    details.push('Insufficient valid depth pixels in object ROI.');
  } else if (estimate.qualityStatus === 'LOW_CONFIDENCE') {
    rejectionReasons.push('LOW_SPATIAL_QUALITY');
    details.push('Relative depth estimate quality is too low for metric conversion.');
  } else if (estimate.qualityStatus === 'UNAVAILABLE' || estimate.relativeDepthMedian === null) {
    rejectionReasons.push('INVALID_RELATIVE_DEPTH');
    details.push('Relative depth value is unavailable.');
  }

  if (
    rejectionReasons.length > 0 ||
    !profile ||
    !profile.parameters ||
    !profile.relativeDepthDomain ||
    estimate.relativeDepthMedian === null
  ) {
    return {
      detectionId: estimate.detectionId,
      label: estimate.label,
      estimatedDistanceMeters: null,
      uncertaintyIntervalMeters: null,
      calibrationStatus: compat.status,
      depthQualityStatus: estimate.qualityStatus,
      measurementTimestampMs: nowMs,
      validatedRangeMeters: profile?.validatedDistanceRange ?? null,
      rejectionReasons,
      detail: details.length > 0 ? details.join(' ') : null,
    };
  }

  const pred = predictCalibratedDistanceMeters(
    estimate.relativeDepthMedian,
    profile.parameters,
    profile.relativeDepthDomain,
    profile.validatedDistanceRange,
  );

  if (pred.distanceMeters === null) {
    const reason = pred.reason ?? 'NON_FINITE_PREDICTION';
    return {
      detectionId: estimate.detectionId,
      label: estimate.label,
      estimatedDistanceMeters: null,
      uncertaintyIntervalMeters: null,
      calibrationStatus: compat.status,
      depthQualityStatus: estimate.qualityStatus,
      measurementTimestampMs: nowMs,
      validatedRangeMeters: profile.validatedDistanceRange,
      rejectionReasons: [reason],
      detail:
        reason === 'OUT_OF_RANGE_EXTRAPOLATION'
          ? 'Relative depth falls outside the calibrated domain; extrapolation refused.'
          : 'Calibration produced a non-finite or implausible prediction.',
    };
  }

  // Uncertainty interval derives strictly from held-out validation MAE/RMSE if present.
  const margin =
    profile.validationMetrics?.rmseMeters ?? profile.validationMetrics?.maeMeters ?? null;
  const uncertaintyIntervalMeters: readonly [number, number] | null =
    margin !== null && Number.isFinite(margin) && margin >= 0
      ? [Math.max(0, pred.distanceMeters - margin), pred.distanceMeters + margin]
      : null;

  return {
    detectionId: estimate.detectionId,
    label: estimate.label,
    estimatedDistanceMeters: pred.distanceMeters,
    uncertaintyIntervalMeters,
    calibrationStatus: compat.status,
    depthQualityStatus: estimate.qualityStatus,
    measurementTimestampMs: nowMs,
    validatedRangeMeters: profile.validatedDistanceRange,
    rejectionReasons: [],
    detail: null,
  };
}
