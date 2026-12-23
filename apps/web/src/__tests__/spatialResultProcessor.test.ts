import { describe, expect, it } from 'vitest';
import {
  SpatialResultProcessor,
  associateDetectionsWithDepth,
} from '../services/spatial/spatialResultProcessor';
import { computeDepthTransform } from '../services/depth/depthPreprocessor';
import type { DepthMap } from '../services/depth/depthTypes';
import type { DetectionResult } from '../services/detection/detectionTypes';

function makeDepthMap(
  timestampMs: number,
  valuesFn: (x: number, y: number) => number = (x) => (x < 14 ? 1.0 : 5.0),
): DepthMap {
  const w = 28;
  const h = 28;
  const values = new Float32Array(w * h);
  const validMask = new Uint8Array(w * h);
  let validPixelCount = 0;
  let minValue = Number.POSITIVE_INFINITY;
  let maxValue = Number.NEGATIVE_INFINITY;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const v = valuesFn(x, y);
      if (Number.isFinite(v)) {
        values[idx] = v;
        validMask[idx] = 1;
        validPixelCount += 1;
        if (v < minValue) minValue = v;
        if (v > maxValue) maxValue = v;
      }
    }
  }

  return {
    frameId: 1,
    timestampMs,
    width: w,
    height: h,
    kind: 'relative-inverse',
    values,
    validMask,
    validPixelCount,
    minValue: validPixelCount > 0 ? minValue : 0,
    maxValue: validPixelCount > 0 ? maxValue : 0,
    modelId: 'depth-anything-v2-small-q8-onnx',
    inferenceTimeMs: 50,
    transform: computeDepthTransform(28, 28, 28, 28, 14),
  };
}

function makeDetectionResult(
  timestampMs: number,
  confidence = 0.9,
  box = { x: 0.5, y: 0.25, width: 0.4, height: 0.4 },
): DetectionResult {
  return {
    frameId: 1,
    timestampMs,
    frameWidth: 28,
    frameHeight: 28,
    detections: [{ id: 'det-1', classId: 56, label: 'chair', confidence, box }],
    inferenceTimeMs: 25,
    totalTimeMs: 30,
    modelId: 'yolox-nano-coco-onnx',
  };
}

describe('SpatialResultProcessor & confidence evaluation', () => {
  it('associates valid regions and keeps detectionConfidence separate from depthConfidence', () => {
    const res = associateDetectionsWithDepth(
      makeDetectionResult(1000, 0.88),
      makeDepthMap(1050),
      {},
      1100,
    );
    expect(res.isStale).toBe(false);
    expect(res.estimates).toHaveLength(1);
    const est = res.estimates[0]!;
    expect(est.qualityStatus).toBe('GOOD');
    expect(est.relativeDepthMedian).toBe(5.0);
    expect(est.detectionConfidence).toBeCloseTo(0.88);
    expect(est.depthConfidence).toBeGreaterThan(0.7);
  });

  it('flags stale depth maps and mismatched timestamps and suppresses depth values', () => {
    const stale = associateDetectionsWithDepth(
      makeDetectionResult(4000),
      makeDepthMap(1000),
      { maxDepthStalenessMs: 2000, maxTimestampDeltaMs: 1000 },
      4100,
    );
    expect(stale.isStale).toBe(true);
    expect(stale.estimates[0]?.qualityStatus).toBe('STALE');
    expect(stale.estimates[0]?.relativeDepthMedian).toBeNull();
  });

  it('flags INSUFFICIENT_SAMPLES and UNAVAILABLE when ROI has few or zero valid pixels', () => {
    const allInvalid = associateDetectionsWithDepth(
      makeDetectionResult(1000),
      makeDepthMap(1000, () => Number.NaN),
      {},
      1000,
    );
    expect(allInvalid.estimates[0]?.qualityStatus).toBe('UNAVAILABLE');
    expect(allInvalid.estimates[0]?.relativeDepthMedian).toBeNull();

    const tiny = associateDetectionsWithDepth(
      makeDetectionResult(1000, 0.9, { x: 0.5, y: 0.5, width: 0.01, height: 0.01 }),
      makeDepthMap(1000, () => 4.0),
      { minValidPixelCount: 4 },
      1000,
    );
    expect(tiny.estimates[0]?.qualityStatus).toBe('INSUFFICIENT_SAMPLES');
  });

  it('rejects out-of-order async pairs and resets cleanly', () => {
    const processor = new SpatialResultProcessor();
    const newer = processor.process(makeDetectionResult(2000), makeDepthMap(2000), 2000);
    expect(newer).not.toBeNull();

    const older = processor.process(makeDetectionResult(1500), makeDepthMap(1500), 2050);
    expect(older).toBeNull();

    processor.reset();
    const afterReset = processor.process(makeDetectionResult(1500), makeDepthMap(1500), 1500);
    expect(afterReset).not.toBeNull();
  });
});
