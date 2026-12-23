import { describe, expect, it } from 'vitest';
import { DEFAULT_PREPROCESSING_VERSION } from '../services/calibration/calibrationDataCollector';
import { fitCalibrationModel } from '../services/calibration/calibrationFitter';
import { predictCalibratedDistanceMeters } from '../services/calibration/calibrationModel';
import type {
  CalibrationSample,
  CameraConfiguration,
} from '../services/calibration/calibrationTypes';

const CAMERA: CameraConfiguration = {
  deviceLabel: 'Mock',
  facingMode: 'environment',
  videoWidth: 1280,
  videoHeight: 720,
  zoomLevel: 1,
  depthModelId: 'depth-anything-v2-small-q8-onnx',
  preprocessingVersion: DEFAULT_PREPROCESSING_VERSION,
};

function makeSample(
  id: string,
  distanceM: number,
  relativeDepth: number,
  split: 'calibration' | 'validation' = 'calibration',
): CalibrationSample {
  return {
    id,
    split,
    label: 'chair',
    classId: 56,
    relativeDepthMedian: relativeDepth,
    relativeDepthIqr: 0.1,
    depthKind: 'relative-inverse',
    roi: {
      boxX: 0.3,
      boxY: 0.3,
      boxWidth: 0.2,
      boxHeight: 0.3,
      validPixelCount: 50,
      totalRoiPixels: 50,
    },
    groundTruthDistanceMeters: distanceM,
    sourceFrameTimestampMs: 1000,
    depthTimestampMs: 1000,
    cameraConfig: CAMERA,
    validPixelRatio: 1,
    detectionConfidence: 0.9,
    collectedAtIso: '2026-12-23T00:00:00.000Z',
    verifiedByResearcher: true,
    accepted: true,
  };
}

describe('calibrationFitter & calibrationModel (synthetic software tests)', () => {
  it('fits inverse-linear model accurately on noiseless affine inverse-depth synthetic data', () => {
    // True synthetic relation: 1 / d = 0.5 * r + 0.0  => r = 2 / d
    const samples: CalibrationSample[] = [
      makeSample('c1', 1.0, 2.0),
      makeSample('c2', 1.0, 2.0),
      makeSample('c3', 2.0, 1.0),
      makeSample('c4', 2.0, 1.0),
      makeSample('c5', 4.0, 0.5),
      makeSample('c6', 4.0, 0.5),
      // Poisoned validation sample must be ignored during fitting
      makeSample('v1', 1.0, 99.0, 'validation'),
    ];

    const fit = fitCalibrationModel(samples, 'inverse-linear');
    expect(fit.ok).toBe(true);
    expect(fit.sampleCountUsed).toBe(6);
    expect(fit.parameters?.kind).toBe('inverse-linear');
    if (fit.parameters?.kind === 'inverse-linear') {
      expect(fit.parameters.slope).toBeCloseTo(0.5, 5);
      expect(fit.parameters.intercept).toBeCloseTo(0, 5);
    }

    const pred = predictCalibratedDistanceMeters(
      1.0,
      fit.parameters!,
      fit.relativeDepthDomain!,
      fit.validatedDistanceRange,
    );
    expect(pred.distanceMeters).toBeCloseTo(2.0, 4);

    // Extrapolation outside [0.5, 2.0] relative depth must be refused
    const extra = predictCalibratedDistanceMeters(
      0.2,
      fit.parameters!,
      fit.relativeDepthDomain!,
      fit.validatedDistanceRange,
    );
    expect(extra.distanceMeters).toBeNull();
    expect(extra.reason).toBe('OUT_OF_RANGE_EXTRAPOLATION');
  });

  it('rejects insufficient datasets, degenerate depth span, and non-monotonic inverse-linear slopes', () => {
    const tooFew = [makeSample('c1', 1.0, 2.0), makeSample('c2', 2.0, 1.0)];
    expect(fitCalibrationModel(tooFew, 'inverse-linear').ok).toBe(false);

    const degenerate = [
      makeSample('c1', 1.0, 2.0),
      makeSample('c2', 1.0, 2.0),
      makeSample('c3', 2.0, 2.01),
      makeSample('c4', 2.0, 2.01),
      makeSample('c5', 3.0, 2.02),
      makeSample('c6', 3.0, 2.02),
    ];
    expect(fitCalibrationModel(degenerate, 'inverse-linear').ok).toBe(false);

    // Inverted slope (higher relativeDepth => larger distance) must be rejected
    const inverted = [
      makeSample('c1', 1.0, 0.5),
      makeSample('c2', 1.0, 0.5),
      makeSample('c3', 2.0, 1.0),
      makeSample('c4', 2.0, 1.0),
      makeSample('c5', 4.0, 2.0),
      makeSample('c6', 4.0, 2.0),
    ];
    expect(fitCalibrationModel(inverted, 'inverse-linear').ok).toBe(false);
  });

  it('fits monotonic-piecewise model with PAV isotonic enforcement', () => {
    const samples: CalibrationSample[] = [
      makeSample('c1', 1.0, 4.0),
      makeSample('c2', 1.0, 4.0),
      makeSample('c3', 2.0, 2.0),
      makeSample('c4', 2.0, 2.0),
      makeSample('c5', 3.0, 1.0),
      makeSample('c6', 3.0, 1.0),
    ];

    const fit = fitCalibrationModel(samples, 'monotonic-piecewise');
    expect(fit.ok).toBe(true);
    expect(fit.parameters?.kind).toBe('monotonic-piecewise');

    const mid = predictCalibratedDistanceMeters(
      3.0,
      fit.parameters!,
      fit.relativeDepthDomain!,
      fit.validatedDistanceRange,
    );
    expect(mid.distanceMeters).toBeCloseTo(1.5, 4);
  });
});
