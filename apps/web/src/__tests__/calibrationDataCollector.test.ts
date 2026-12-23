import { describe, expect, it } from 'vitest';
import {
  CalibrationDataCollector,
  DEFAULT_PREPROCESSING_VERSION,
  createCalibrationSample,
  validateCalibrationSample,
  validateGroundTruthDistance,
} from '../services/calibration/calibrationDataCollector';
import type { CameraConfiguration } from '../services/calibration/calibrationTypes';
import type { ObjectSpatialEstimate } from '../services/spatial/spatialTypes';

const CAMERA: CameraConfiguration = {
  deviceLabel: 'Mock Rear Camera',
  facingMode: 'environment',
  videoWidth: 1280,
  videoHeight: 720,
  zoomLevel: 1,
  depthModelId: 'depth-anything-v2-small-q8-onnx',
  preprocessingVersion: DEFAULT_PREPROCESSING_VERSION,
};

function makeEstimate(overrides: Partial<ObjectSpatialEstimate> = {}): ObjectSpatialEstimate {
  return {
    detectionId: 'det-1',
    classId: 56,
    label: 'chair',
    detectionConfidence: 0.9,
    box: { x: 0.3, y: 0.3, width: 0.3, height: 0.4 },
    depthKind: 'relative-inverse',
    relativeDepthMedian: 2.5,
    relativeDepthP25: 2.3,
    relativeDepthP75: 2.7,
    relativeDepthIqr: 0.4,
    validPixelCount: 100,
    totalRoiPixels: 100,
    validPixelRatio: 1.0,
    detectionTimestampMs: 1000,
    depthTimestampMs: 1020,
    freshnessMs: 20,
    timestampDeltaMs: 20,
    qualityStatus: 'GOOD',
    depthConfidence: 0.85,
    reasons: [],
    ...overrides,
  };
}

describe('calibrationDataCollector (synthetic software tests — NOT physical validation)', () => {
  it('validates ground-truth distance bounds and rejects non-finite values', () => {
    expect(validateGroundTruthDistance(1.5).valid).toBe(true);
    expect(validateGroundTruthDistance(0).valid).toBe(false);
    expect(validateGroundTruthDistance(-2).valid).toBe(false);
    expect(validateGroundTruthDistance(25).valid).toBe(false);
    expect(validateGroundTruthDistance(Number.NaN).valid).toBe(false);
    expect(validateGroundTruthDistance(Number.POSITIVE_INFINITY).valid).toBe(false);
  });

  it('creates valid calibration samples without raw images and defaults verifiedByResearcher to false', () => {
    const sample = createCalibrationSample({
      estimate: makeEstimate(),
      groundTruthDistanceMeters: 2.0,
      split: 'calibration',
      cameraConfig: CAMERA,
      sampleId: 'cal-1',
    });

    expect(sample).not.toBeNull();
    expect(sample?.verifiedByResearcher).toBe(false);
    expect(sample?.accepted).toBe(true);
    expect(Object.keys(sample ?? {})).not.toContain('imageData');
    expect(validateCalibrationSample(sample!).valid).toBe(true);
  });

  it('rejects stale, unavailable, or non-finite estimates during capture', () => {
    expect(
      createCalibrationSample({
        estimate: makeEstimate({ qualityStatus: 'STALE' }),
        groundTruthDistanceMeters: 1.5,
        split: 'calibration',
        cameraConfig: CAMERA,
      }),
    ).toBeNull();

    expect(
      createCalibrationSample({
        estimate: makeEstimate({ relativeDepthMedian: null, qualityStatus: 'UNAVAILABLE' }),
        groundTruthDistanceMeters: 1.5,
        split: 'calibration',
        cameraConfig: CAMERA,
      }),
    ).toBeNull();

    expect(
      createCalibrationSample({
        estimate: makeEstimate({ relativeDepthMedian: Number.NaN }),
        groundTruthDistanceMeters: 1.5,
        split: 'calibration',
        cameraConfig: CAMERA,
      }),
    ).toBeNull();
  });

  it('tracks calibration/validation splits, duplicates, rejection flags, and verification', () => {
    const collector = new CalibrationDataCollector();
    const s1 = createCalibrationSample({
      estimate: makeEstimate(),
      groundTruthDistanceMeters: 1.0,
      split: 'calibration',
      cameraConfig: CAMERA,
      sampleId: 's-1',
    })!;
    const s2 = createCalibrationSample({
      estimate: makeEstimate(),
      groundTruthDistanceMeters: 2.0,
      split: 'validation',
      cameraConfig: CAMERA,
      sampleId: 's-2',
    })!;

    expect(collector.addSample(s1)).toBe(true);
    expect(collector.addSample(s1)).toBe(false); // duplicate ID
    expect(collector.addSample(s2)).toBe(true);

    expect(collector.getSamplesBySplit('calibration')).toHaveLength(1);
    expect(collector.getSamplesBySplit('validation')).toHaveLength(1);

    expect(collector.setSampleAccepted('s-1', false, 'blurred frame')).toBe(true);
    expect(collector.getSamplesBySplit('calibration')[0]?.accepted).toBe(false);
    expect(collector.setSampleVerified('s-2', true)).toBe(true);
    expect(collector.getSamplesBySplit('validation')[0]?.verifiedByResearcher).toBe(true);
    expect(collector.removeSample('s-1')).toBe(true);
    expect(collector.getAllSamples()).toHaveLength(1);
  });
});
