import { predictCalibratedDistanceMeters } from './calibrationModel';
import type {
  CalibrationModelParameters,
  CalibrationSample,
  CalibrationValidationMetrics,
  DistanceBandMetrics,
  DistanceRangeMeters,
  RelativeDepthDomain,
} from './calibrationTypes';

export const MIN_VALIDATION_SAMPLES_FOR_NON_PRELIMINARY = 10;

const DISTANCE_BANDS: ReadonlyArray<{ label: string; min: number; max: number }> = [
  { label: '0.5–1.5 m', min: 0, max: 1.5 },
  { label: '1.5–3.0 m', min: 1.5, max: 3.0 },
  { label: '3.0–5.0+ m', min: 3.0, max: Number.POSITIVE_INFINITY },
];

function computeMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? null;
  }
  const left = sorted[mid - 1];
  const right = sorted[mid];
  return left !== undefined && right !== undefined ? (left + right) / 2 : null;
}

/**
 * Evaluates a fitted calibration model on a strictly separate held-out
 * `'validation'` dataset, reporting MAE, RMSE, MAPE, median absolute error,
 * prediction bias, band-level metrics, and leakage checks.
 */
export function validateCalibrationModel(
  calibrationSamples: readonly CalibrationSample[],
  validationSamples: readonly CalibrationSample[],
  parameters: CalibrationModelParameters,
  domain: RelativeDepthDomain,
  validatedRange: DistanceRangeMeters | null,
  evaluatedAtIso: string = new Date().toISOString(),
): CalibrationValidationMetrics {
  const calIds = new Set(
    calibrationSamples.filter((s) => s.split === 'calibration').map((s) => s.id),
  );
  const calFrameKeys = new Set(
    calibrationSamples
      .filter((s) => s.split === 'calibration')
      .map((s) => `${s.depthTimestampMs}:${s.classId}`),
  );

  const notes: string[] = [];
  let leakageCheckPassed = true;

  for (const v of validationSamples) {
    if (v.split !== 'validation') continue;
    if (calIds.has(v.id) || calFrameKeys.has(`${v.depthTimestampMs}:${v.classId}`)) {
      leakageCheckPassed = false;
      notes.push(`Potential data leakage detected for validation sample '${v.id}'.`);
    }
  }

  const eligible = validationSamples.filter((s) => s.split === 'validation' && s.accepted);
  let acceptedCount = 0;
  let rejectedCount = 0;

  const absErrors: number[] = [];
  const signedErrors: number[] = [];
  const pctErrors: number[] = [];

  const bandAccum = DISTANCE_BANDS.map((band) => ({
    band,
    absErrSum: 0,
    sqErrSum: 0,
    signedErrSum: 0,
    count: 0,
  }));

  for (const sample of eligible) {
    const pred = predictCalibratedDistanceMeters(
      sample.relativeDepthMedian,
      parameters,
      domain,
      validatedRange,
    );
    if (pred.distanceMeters === null) {
      rejectedCount += 1;
      continue;
    }

    const signedErr = pred.distanceMeters - sample.groundTruthDistanceMeters;
    const absErr = Math.abs(signedErr);
    acceptedCount += 1;
    absErrors.push(absErr);
    signedErrors.push(signedErr);
    if (sample.groundTruthDistanceMeters > 0) {
      pctErrors.push((absErr / sample.groundTruthDistanceMeters) * 100);
    }

    for (const acc of bandAccum) {
      if (
        sample.groundTruthDistanceMeters >= acc.band.min &&
        sample.groundTruthDistanceMeters < acc.band.max
      ) {
        acc.absErrSum += absErr;
        acc.sqErrSum += signedErr * signedErr;
        acc.signedErrSum += signedErr;
        acc.count += 1;
        break;
      }
    }
  }

  if (acceptedCount === 0) {
    notes.push('No held-out validation samples fell within the fitted domain.');
    return {
      isPreliminary: true,
      acceptedCount: 0,
      rejectedCount,
      maeMeters: null,
      rmseMeters: null,
      mapePercent: null,
      medianAbsoluteErrorMeters: null,
      biasMeters: null,
      bandMetrics: [],
      evaluatedAtIso,
      leakageCheckPassed,
      notes,
    };
  }

  const maeMeters = absErrors.reduce((a, b) => a + b, 0) / acceptedCount;
  const rmseMeters = Math.sqrt(signedErrors.reduce((a, e) => a + e * e, 0) / acceptedCount);
  const mapePercent =
    pctErrors.length > 0 ? pctErrors.reduce((a, b) => a + b, 0) / pctErrors.length : null;
  const medianAbsoluteErrorMeters = computeMedian(absErrors);
  const biasMeters = signedErrors.reduce((a, b) => a + b, 0) / acceptedCount;

  const bandMetrics: DistanceBandMetrics[] = bandAccum
    .filter((acc) => acc.count > 0)
    .map((acc) => ({
      bandLabel: acc.band.label,
      minMeters: acc.band.min,
      maxMeters: acc.band.max,
      count: acc.count,
      maeMeters: acc.absErrSum / acc.count,
      rmseMeters: Math.sqrt(acc.sqErrSum / acc.count),
      biasMeters: acc.signedErrSum / acc.count,
    }));

  const isPreliminary =
    !leakageCheckPassed || acceptedCount < MIN_VALIDATION_SAMPLES_FOR_NON_PRELIMINARY;
  if (isPreliminary && acceptedCount < MIN_VALIDATION_SAMPLES_FOR_NON_PRELIMINARY) {
    notes.push(
      `Preliminary result: ${acceptedCount} accepted held-out samples (< ${MIN_VALIDATION_SAMPLES_FOR_NON_PRELIMINARY} minimum).`,
    );
  }

  return {
    isPreliminary,
    acceptedCount,
    rejectedCount,
    maeMeters,
    rmseMeters,
    mapePercent,
    medianAbsoluteErrorMeters,
    biasMeters,
    bandMetrics,
    evaluatedAtIso,
    leakageCheckPassed,
    notes,
  };
}
