import type {
  CalibrationModelParameters,
  DistanceRangeMeters,
  RelativeDepthDomain,
} from './calibrationTypes';

export const INVERSE_LINEAR_MODEL_VERSION = 'dav2-inv-linear-v1' as const;
export const MONOTONIC_PIECEWISE_MODEL_VERSION = 'dav2-monotonic-pwl-v1' as const;

const MIN_POSITIVE_DISTANCE_M = 0.05;
const MAX_PLAUSIBLE_DISTANCE_M = 50;
const MIN_INV_DEPTH_DENOM = 1e-4;

/**
 * Checks whether `parameters` are structurally valid, finite, and monotonic
 * for relative-inverse depth (higher relative depth => smaller metric distance).
 */
export function areCalibrationParametersValid(
  parameters: CalibrationModelParameters | null,
  domain: RelativeDepthDomain | null,
): boolean {
  if (!parameters || !domain) {
    return false;
  }

  if (
    !Number.isFinite(domain.minRelativeDepth) ||
    !Number.isFinite(domain.maxRelativeDepth) ||
    domain.maxRelativeDepth <= domain.minRelativeDepth
  ) {
    return false;
  }

  if (parameters.kind === 'inverse-linear') {
    if (!Number.isFinite(parameters.slope) || !Number.isFinite(parameters.intercept)) {
      return false;
    }
    // For relative-inverse depth, higher r means closer => larger 1/d => slope must be > 0.
    if (parameters.slope <= 0) {
      return false;
    }
    const minDenom = parameters.slope * domain.minRelativeDepth + parameters.intercept;
    const maxDenom = parameters.slope * domain.maxRelativeDepth + parameters.intercept;
    if (
      !Number.isFinite(minDenom) ||
      !Number.isFinite(maxDenom) ||
      minDenom <= MIN_INV_DEPTH_DENOM ||
      maxDenom <= MIN_INV_DEPTH_DENOM
    ) {
      return false;
    }
    return true;
  }

  const anchors = parameters.anchors;
  if (anchors.length < 2) {
    return false;
  }

  for (let i = 0; i < anchors.length; i++) {
    const cur = anchors[i];
    if (
      !cur ||
      !Number.isFinite(cur.relativeDepth) ||
      !Number.isFinite(cur.distanceMeters) ||
      cur.distanceMeters < MIN_POSITIVE_DISTANCE_M ||
      cur.distanceMeters > MAX_PLAUSIBLE_DISTANCE_M
    ) {
      return false;
    }
    if (i > 0) {
      const prev = anchors[i - 1]!;
      // Must strictly increase in relative depth and stay non-increasing in distance.
      if (cur.relativeDepth <= prev.relativeDepth) {
        return false;
      }
      if (cur.distanceMeters > prev.distanceMeters + 1e-9) {
        return false;
      }
    }
  }

  return true;
}

export interface RawPredictionResult {
  readonly distanceMeters: number | null;
  readonly reason: 'OUT_OF_RANGE_EXTRAPOLATION' | 'NON_FINITE_PREDICTION' | null;
}

/**
 * Evaluates a validated calibration model inside its fitted relative-depth
 * domain and distance range. Strictly refuses extrapolation outside domain.
 */
export function predictCalibratedDistanceMeters(
  relativeDepth: number,
  parameters: CalibrationModelParameters,
  domain: RelativeDepthDomain,
  validatedRange: DistanceRangeMeters | null,
): RawPredictionResult {
  if (!Number.isFinite(relativeDepth)) {
    return { distanceMeters: null, reason: 'NON_FINITE_PREDICTION' };
  }

  if (relativeDepth < domain.minRelativeDepth || relativeDepth > domain.maxRelativeDepth) {
    return { distanceMeters: null, reason: 'OUT_OF_RANGE_EXTRAPOLATION' };
  }

  let predicted: number;

  if (parameters.kind === 'inverse-linear') {
    const inverseMeters = parameters.slope * relativeDepth + parameters.intercept;
    if (!Number.isFinite(inverseMeters) || inverseMeters <= MIN_INV_DEPTH_DENOM) {
      return { distanceMeters: null, reason: 'NON_FINITE_PREDICTION' };
    }
    predicted = 1 / inverseMeters;
  } else {
    const anchors = parameters.anchors;
    if (anchors.length < 2) {
      return { distanceMeters: null, reason: 'NON_FINITE_PREDICTION' };
    }

    let found = anchors[anchors.length - 1]!.distanceMeters;
    for (let i = 0; i < anchors.length - 1; i++) {
      const left = anchors[i]!;
      const right = anchors[i + 1]!;
      if (relativeDepth >= left.relativeDepth && relativeDepth <= right.relativeDepth) {
        const span = right.relativeDepth - left.relativeDepth;
        if (span <= 0) {
          return { distanceMeters: null, reason: 'NON_FINITE_PREDICTION' };
        }
        const t = (relativeDepth - left.relativeDepth) / span;
        found = left.distanceMeters + t * (right.distanceMeters - left.distanceMeters);
        break;
      }
    }
    predicted = found;
  }

  if (
    !Number.isFinite(predicted) ||
    predicted < MIN_POSITIVE_DISTANCE_M ||
    predicted > MAX_PLAUSIBLE_DISTANCE_M
  ) {
    return { distanceMeters: null, reason: 'NON_FINITE_PREDICTION' };
  }

  if (
    validatedRange &&
    (predicted < validatedRange.minMeters * 0.9 || predicted > validatedRange.maxMeters * 1.1)
  ) {
    return { distanceMeters: null, reason: 'OUT_OF_RANGE_EXTRAPOLATION' };
  }

  return { distanceMeters: predicted, reason: null };
}
