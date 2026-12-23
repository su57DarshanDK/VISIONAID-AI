import { describe, expect, it } from 'vitest';
import { DEFAULT_PREPROCESSING_VERSION } from '../services/calibration/calibrationDataCollector';
import { fitCalibrationModel } from '../services/calibration/calibrationFitter';
import {
  buildCalibrationProfile,
  checkProfileCompatibility,
  createUnvalidatedProfile,
} from '../services/calibration/calibrationProfile';
import {
  deserializeCalibrationBundle,
  loadCalibrationBundle,
  saveCalibrationBundle,
  serializeCalibrationBundle,
  type StorageAdapter,
} from '../services/calibration/calibrationStorage';
import { estimateMetricDistance } from '../services/calibration/metricDistanceEstimator';
import type {
  CalibrationSample,
  CameraConfiguration,
} from '../services/calibration/calibrationTypes';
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

function makeCalSample(id: string, distanceM: number, rel: number): CalibrationSample {
  return {
    id,
    split: 'calibration',
    label: 'chair',
    classId: 56,
    relativeDepthMedian: rel,
    relativeDepthIqr: 0.05,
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
    sourceFrameTimestampMs: 1000,
    depthTimestampMs: 1000,
    cameraConfig: CAMERA,
    validPixelRatio: 1,
    detectionConfidence: 0.9,
    collectedAtIso: '2026-12-23T00:00:00Z',
    verifiedByResearcher: true,
    accepted: true,
  };
}

function makeSpatial(overrides: Partial<ObjectSpatialEstimate> = {}): ObjectSpatialEstimate {
  return {
    detectionId: 'det-1',
    classId: 56,
    label: 'chair',
    detectionConfidence: 0.9,
    box: { x: 0.3, y: 0.3, width: 0.2, height: 0.3 },
    depthKind: 'relative-inverse',
    relativeDepthMedian: 1.0,
    relativeDepthP25: 0.95,
    relativeDepthP75: 1.05,
    relativeDepthIqr: 0.1,
    validPixelCount: 60,
    totalRoiPixels: 60,
    validPixelRatio: 1.0,
    detectionTimestampMs: 2000,
    depthTimestampMs: 2050,
    freshnessMs: 50,
    timestampDeltaMs: 50,
    qualityStatus: 'GOOD',
    depthConfidence: 0.9,
    reasons: [],
    ...overrides,
  };
}

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

describe('metricDistanceEstimator, profile compatibility & storage (synthetic software tests)', () => {
  const samples = [
    makeCalSample('c1', 1.0, 2.0),
    makeCalSample('c2', 1.0, 2.0),
    makeCalSample('c3', 2.0, 1.0),
    makeCalSample('c4', 2.0, 1.0),
    makeCalSample('c5', 4.0, 0.5),
    makeCalSample('c6', 4.0, 0.5),
  ];
  const fit = fitCalibrationModel(samples, 'inverse-linear');
  const validatedProfile = buildCalibrationProfile('Test', CAMERA, fit, samples, {
    isPreliminary: false,
    acceptedCount: 10,
    rejectedCount: 0,
    maeMeters: 0.1,
    rmseMeters: 0.15,
    mapePercent: 5,
    medianAbsoluteErrorMeters: 0.08,
    biasMeters: 0.01,
    bandMetrics: [],
    evaluatedAtIso: '2026-12-23T00:00:00Z',
    leakageCheckPassed: true,
    notes: [],
  });

  it('rejects unvalidated profiles, camera mismatches, stale timestamps, low quality, and extrapolation', () => {
    const unval = createUnvalidatedProfile(CAMERA);
    const rUnval = estimateMetricDistance(makeSpatial(), unval, CAMERA, { nowMs: 2100 });
    expect(rUnval.estimatedDistanceMeters).toBeNull();
    expect(rUnval.rejectionReasons.length).toBeGreaterThan(0);

    const wrongResCamera: CameraConfiguration = { ...CAMERA, videoWidth: 640, videoHeight: 480 };
    const compat = checkProfileCompatibility(validatedProfile, wrongResCamera);
    expect(compat.compatible).toBe(false);
    expect(compat.status).toBe('RECALIBRATION_REQUIRED');
    expect(compat.reasons).toContain('CAMERA_MISMATCH');

    const stale = estimateMetricDistance(
      makeSpatial({ qualityStatus: 'STALE', freshnessMs: 5000 }),
      validatedProfile,
      CAMERA,
      { nowMs: 7000 },
    );
    expect(stale.estimatedDistanceMeters).toBeNull();
    expect(stale.rejectionReasons).toContain('STALE_DEPTH');

    const lowQuality = estimateMetricDistance(
      makeSpatial({ qualityStatus: 'LOW_CONFIDENCE' }),
      validatedProfile,
      CAMERA,
      { nowMs: 2100 },
    );
    expect(lowQuality.estimatedDistanceMeters).toBeNull();
    expect(lowQuality.rejectionReasons).toContain('LOW_SPATIAL_QUALITY');

    const extrap = estimateMetricDistance(
      makeSpatial({ relativeDepthMedian: 0.1 }),
      validatedProfile,
      CAMERA,
      { nowMs: 2100 },
    );
    expect(extrap.estimatedDistanceMeters).toBeNull();
    expect(extrap.rejectionReasons).toContain('OUT_OF_RANGE_EXTRAPOLATION');
  });

  it('returns calibrated distance and RMSE-based uncertainty interval when all checks pass', () => {
    const est = estimateMetricDistance(
      makeSpatial({ relativeDepthMedian: 1.0 }),
      validatedProfile,
      CAMERA,
      {
        nowMs: 2100,
      },
    );
    expect(est.rejectionReasons).toEqual([]);
    expect(est.calibrationStatus).toBe('VALIDATED');
    expect(est.estimatedDistanceMeters).toBeCloseTo(2.0, 4);
    expect(est.uncertaintyIntervalMeters?.[0]).toBeCloseTo(1.85, 4);
    expect(est.uncertaintyIntervalMeters?.[1]).toBeCloseTo(2.15, 4);
  });

  it('serializes, saves, loads, and rejects incompatible schema versions', () => {
    const storage = createMemoryStorage();
    expect(saveCalibrationBundle(validatedProfile, samples, storage)).toBe(true);

    const loaded = loadCalibrationBundle(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.profile?.profileId).toBe(validatedProfile.profileId);
    expect(loaded?.samples).toHaveLength(6);

    const badVersion = serializeCalibrationBundle(validatedProfile, samples).replace(
      '"1.0.0"',
      '"0.0.1"',
    );
    expect(deserializeCalibrationBundle(badVersion)).toBeNull();
    expect(deserializeCalibrationBundle('not-json')).toBeNull();
  });
});
