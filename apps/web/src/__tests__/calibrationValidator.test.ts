import { describe, expect, it } from 'vitest';
import { DEFAULT_PREPROCESSING_VERSION } from '../services/calibration/calibrationDataCollector';
import { validateCalibrationModel } from '../services/calibration/calibrationValidator';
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
  split: 'calibration' | 'validation',
  distanceM: number,
  relativeDepth: number,
  ts: number,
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
      boxX: 0.2,
      boxY: 0.2,
      boxWidth: 0.3,
      boxHeight: 0.3,
      validPixelCount: 50,
      totalRoiPixels: 50,
    },
    groundTruthDistanceMeters: distanceM,
    sourceFrameTimestampMs: ts,
    depthTimestampMs: ts,
    cameraConfig: CAMERA,
    validPixelRatio: 1,
    detectionConfidence: 0.9,
    collectedAtIso: '2026-12-23T00:00:00.000Z',
    verifiedByResearcher: true,
    accepted: true,
  };
}

describe('calibrationValidator (synthetic software tests — NOT real accuracy)', () => {
  it('computes MAE, RMSE, MAPE, median AE, bias, band metrics, and rejected out-of-range counts', () => {
    // Model: 1/d = 0.5 * r => d = 2 / r
    const params = { kind: 'inverse-linear' as const, slope: 0.5, intercept: 0 };
    const domain = { minRelativeDepth: 0.4, maxRelativeDepth: 4.0 };
    const range = { minMeters: 0.5, maxMeters: 5.0 };

    const cal = [makeSample('c1', 'calibration', 1.0, 2.0, 100)];
    const val = [
      makeSample('v1', 'validation', 1.0, 2.0, 200), // pred=1.0, err=0.0
      makeSample('v2', 'validation', 2.0, 0.8, 300), // pred=2.5, err=+0.5
      makeSample('v3', 'validation', 5.0, 0.2, 400), // out-of-range -> rejected
    ];

    const metrics = validateCalibrationModel(
      cal,
      val,
      params,
      domain,
      range,
      '2026-12-23T00:00:00Z',
    );
    expect(metrics.leakageCheckPassed).toBe(true);
    expect(metrics.isPreliminary).toBe(true); // < 10 held-out samples
    expect(metrics.acceptedCount).toBe(2);
    expect(metrics.rejectedCount).toBe(1);
    expect(metrics.maeMeters).toBeCloseTo(0.25, 5);
    expect(metrics.rmseMeters).toBeCloseTo(Math.sqrt(0.125), 5);
    expect(metrics.biasMeters).toBeCloseTo(0.25, 5);
    expect(metrics.medianAbsoluteErrorMeters).toBeCloseTo(0.25, 5);
    expect(metrics.mapePercent).toBeCloseTo(12.5, 5);
    expect(metrics.bandMetrics.length).toBeGreaterThan(0);
  });

  it('detects data leakage between calibration and validation sets', () => {
    const params = { kind: 'inverse-linear' as const, slope: 0.5, intercept: 0 };
    const domain = { minRelativeDepth: 0.4, maxRelativeDepth: 4.0 };
    const cal = [makeSample('dup-id', 'calibration', 1.0, 2.0, 1000)];
    const val = [makeSample('dup-id', 'validation', 1.0, 2.0, 1000)];

    const metrics = validateCalibrationModel(cal, val, params, domain, null);
    expect(metrics.leakageCheckPassed).toBe(false);
    expect(metrics.isPreliminary).toBe(true);
  });
});
