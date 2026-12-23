import {
  INVERSE_LINEAR_MODEL_VERSION,
  MONOTONIC_PIECEWISE_MODEL_VERSION,
  areCalibrationParametersValid,
  predictCalibratedDistanceMeters,
} from './calibrationModel';
import type {
  CalibrationFitResult,
  CalibrationModelKind,
  CalibrationSample,
  DistanceRangeMeters,
  MonotonicAnchorPoint,
  RelativeDepthDomain,
} from './calibrationTypes';

export const MIN_CALIBRATION_SAMPLES = 6;
export const MIN_DISTINCT_DISTANCE_LEVELS = 3;
export const MIN_RELATIVE_DEPTH_SPAN = 0.05;

function failFit(modelKind: CalibrationModelKind, reason: string): CalibrationFitResult {
  return {
    ok: false,
    modelKind,
    calibrationModelVersion:
      modelKind === 'inverse-linear'
        ? INVERSE_LINEAR_MODEL_VERSION
        : MONOTONIC_PIECEWISE_MODEL_VERSION,
    parameters: null,
    validatedDistanceRange: null,
    relativeDepthDomain: null,
    sampleCountUsed: 0,
    trainRmseMeters: null,
    reason,
  };
}

function getUsableCalibrationSamples(samples: readonly CalibrationSample[]): CalibrationSample[] {
  return samples.filter(
    (s) =>
      s.split === 'calibration' &&
      s.accepted &&
      s.depthKind === 'relative-inverse' &&
      Number.isFinite(s.relativeDepthMedian) &&
      Number.isFinite(s.groundTruthDistanceMeters) &&
      s.groundTruthDistanceMeters > 0,
  );
}

function computeDistanceRangeAndDomain(usable: readonly CalibrationSample[]): {
  range: DistanceRangeMeters;
  domain: RelativeDepthDomain;
  distinctLevels: number;
} {
  let minM = Number.POSITIVE_INFINITY;
  let maxM = Number.NEGATIVE_INFINITY;
  let minR = Number.POSITIVE_INFINITY;
  let maxR = Number.NEGATIVE_INFINITY;
  const roundedLevels = new Set<string>();

  for (const s of usable) {
    if (s.groundTruthDistanceMeters < minM) minM = s.groundTruthDistanceMeters;
    if (s.groundTruthDistanceMeters > maxM) maxM = s.groundTruthDistanceMeters;
    if (s.relativeDepthMedian < minR) minR = s.relativeDepthMedian;
    if (s.relativeDepthMedian > maxR) maxR = s.relativeDepthMedian;
    roundedLevels.add(s.groundTruthDistanceMeters.toFixed(2));
  }

  return {
    range: { minMeters: minM, maxMeters: maxM },
    domain: { minRelativeDepth: minR, maxRelativeDepth: maxR },
    distinctLevels: roundedLevels.size,
  };
}

/**
 * Pool Adjacent Violators (PAV) algorithm ensuring distances are monotonically
 * non-increasing as relative inverse depth increases.
 */
function isotonicNonIncreasing(points: readonly MonotonicAnchorPoint[]): MonotonicAnchorPoint[] {
  interface Block {
    sumR: number;
    sumD: number;
    count: number;
  }

  const blocks: Block[] = [];
  for (const p of points) {
    blocks.push({ sumR: p.relativeDepth, sumD: p.distanceMeters, count: 1 });
    while (blocks.length >= 2) {
      const b = blocks[blocks.length - 1]!;
      const a = blocks[blocks.length - 2]!;
      if (a.sumD / a.count < b.sumD / b.count) {
        a.sumR += b.sumR;
        a.sumD += b.sumD;
        a.count += b.count;
        blocks.pop();
      } else {
        break;
      }
    }
  }

  // Reconstruct strictly increasing relativeDepth anchor points with non-increasing distance.
  const out: MonotonicAnchorPoint[] = [];
  for (const block of blocks) {
    const r = block.sumR / block.count;
    const d = block.sumD / block.count;
    const prev = out[out.length - 1];
    if (prev && r <= prev.relativeDepth) {
      out[out.length - 1] = {
        relativeDepth: (prev.relativeDepth + r) / 2,
        distanceMeters: (prev.distanceMeters + d) / 2,
      };
    } else {
      out.push({ relativeDepth: r, distanceMeters: d });
    }
  }
  return out;
}

/**
 * Fits a calibration model using ONLY `'calibration'` split samples.
 * Never uses `'validation'` split samples (prevents data leakage).
 *
 * - `'inverse-linear'`: closed-form OLS fitting `1 / d = slope * r + intercept`.
 *   Matches the affine-invariant inverse-depth representation of Depth Anything V2.
 * - `'monotonic-piecewise'`: binned monotonic piecewise-linear interpolation
 *   enforced with Pool Adjacent Violators isotonic regression.
 */
export function fitCalibrationModel(
  samples: readonly CalibrationSample[],
  modelKind: CalibrationModelKind = 'inverse-linear',
): CalibrationFitResult {
  const usable = getUsableCalibrationSamples(samples);
  if (usable.length < MIN_CALIBRATION_SAMPLES) {
    return failFit(
      modelKind,
      `Insufficient calibration samples: need at least ${MIN_CALIBRATION_SAMPLES}, got ${usable.length}.`,
    );
  }

  const { range, domain, distinctLevels } = computeDistanceRangeAndDomain(usable);
  if (distinctLevels < MIN_DISTINCT_DISTANCE_LEVELS) {
    return failFit(
      modelKind,
      `Insufficient distinct distance levels: need at least ${MIN_DISTINCT_DISTANCE_LEVELS}, got ${distinctLevels}.`,
    );
  }

  if (domain.maxRelativeDepth - domain.minRelativeDepth < MIN_RELATIVE_DEPTH_SPAN) {
    return failFit(
      modelKind,
      `Degenerate relative-depth range (${(domain.maxRelativeDepth - domain.minRelativeDepth).toFixed(4)} < ${MIN_RELATIVE_DEPTH_SPAN}).`,
    );
  }

  let parameters: CalibrationFitResult['parameters'] = null;
  let effectiveDomain: RelativeDepthDomain = domain;

  if (modelKind === 'inverse-linear') {
    const n = usable.length;
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumXY = 0;

    for (const s of usable) {
      const x = s.relativeDepthMedian;
      const y = 1 / s.groundTruthDistanceMeters;
      sumX += x;
      sumY += y;
      sumXX += x * x;
      sumXY += x * y;
    }

    const denom = n * sumXX - sumX * sumX;
    if (!Number.isFinite(denom) || Math.abs(denom) <= 1e-12) {
      return failFit(modelKind, 'Degenerate design matrix during inverse-linear OLS fit.');
    }

    const slope = (n * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / n;
    parameters = { kind: 'inverse-linear', slope, intercept };
  } else {
    // Group by rounded distance level, average relative depth per distance bin, sort by r ascending.
    const bins = new Map<string, { sumR: number; sumD: number; count: number }>();
    for (const s of usable) {
      const key = s.groundTruthDistanceMeters.toFixed(2);
      const existing = bins.get(key);
      if (existing) {
        existing.sumR += s.relativeDepthMedian;
        existing.sumD += s.groundTruthDistanceMeters;
        existing.count += 1;
      } else {
        bins.set(key, {
          sumR: s.relativeDepthMedian,
          sumD: s.groundTruthDistanceMeters,
          count: 1,
        });
      }
    }

    const rawPoints: MonotonicAnchorPoint[] = [...bins.values()]
      .map((b) => ({
        relativeDepth: b.sumR / b.count,
        distanceMeters: b.sumD / b.count,
      }))
      .sort((a, b) => a.relativeDepth - b.relativeDepth);

    const anchors = isotonicNonIncreasing(rawPoints);
    if (anchors.length < 2) {
      return failFit(modelKind, 'Unable to build at least 2 monotonic anchor points.');
    }
    parameters = { kind: 'monotonic-piecewise', anchors };
    effectiveDomain = {
      minRelativeDepth: anchors[0]!.relativeDepth,
      maxRelativeDepth: anchors[anchors.length - 1]!.relativeDepth,
    };
  }

  if (!areCalibrationParametersValid(parameters, effectiveDomain)) {
    return failFit(
      modelKind,
      'Fitted parameters failed finiteness, positivity, or monotonicity validation.',
    );
  }

  let sqErrSum = 0;
  let evaluatedCount = 0;
  for (const s of usable) {
    const pred = predictCalibratedDistanceMeters(
      s.relativeDepthMedian,
      parameters,
      effectiveDomain,
      range,
    );
    if (pred.distanceMeters !== null) {
      const err = pred.distanceMeters - s.groundTruthDistanceMeters;
      sqErrSum += err * err;
      evaluatedCount += 1;
    }
  }

  const trainRmseMeters = evaluatedCount > 0 ? Math.sqrt(sqErrSum / evaluatedCount) : null;

  return {
    ok: true,
    modelKind,
    calibrationModelVersion:
      modelKind === 'inverse-linear'
        ? INVERSE_LINEAR_MODEL_VERSION
        : MONOTONIC_PIECEWISE_MODEL_VERSION,
    parameters,
    validatedDistanceRange: range,
    relativeDepthDomain: effectiveDomain,
    sampleCountUsed: usable.length,
    trainRmseMeters,
    reason: null,
  };
}
