import { describe, expect, it } from 'vitest';
import { estimateDepthConfidence } from '../services/depth/depthConfidenceEstimator';
import { computeDepthTransform } from '../services/depth/depthPreprocessor';
import type { DepthMap } from '../services/depth/depthTypes';

function makeMap(overrides: Partial<DepthMap> = {}): DepthMap {
  return {
    frameId: 1,
    timestampMs: 1000,
    width: 2,
    height: 2,
    kind: 'relative-inverse',
    values: new Float32Array([1, 2, 3, 4]),
    validMask: new Uint8Array([1, 1, 1, 1]),
    validPixelCount: 4,
    minValue: 1,
    maxValue: 4,
    modelId: 'depth-anything-v2-small-q8-onnx',
    inferenceTimeMs: 100,
    transform: computeDepthTransform(28, 28, 28, 28, 14),
    ...overrides,
  };
}

describe('depthConfidenceEstimator', () => {
  it('reports nominal confidence for fresh, valid, varied depth maps', () => {
    const report = estimateDepthConfidence(makeMap(), { nowMs: 1200 });
    expect(report.isStale).toBe(false);
    expect(report.isLowConfidence).toBe(false);
    expect(report.validPixelRatio).toBe(1);
    expect(report.score).toBeGreaterThan(0.7);
  });

  it('flags stale, low-coverage, and flat depth maps honestly', () => {
    const stale = estimateDepthConfidence(makeMap(), { nowMs: 5000, maxStalenessMs: 2000 });
    expect(stale.isStale).toBe(true);
    expect(stale.isLowConfidence).toBe(true);

    const lowCov = estimateDepthConfidence(makeMap({ validPixelCount: 1 }), { nowMs: 1000 });
    expect(lowCov.isLowConfidence).toBe(true);
    expect(lowCov.validPixelRatio).toBe(0.25);

    const flat = estimateDepthConfidence(makeMap({ minValue: 2, maxValue: 2 }), { nowMs: 1000 });
    expect(flat.isLowConfidence).toBe(true);
  });
});
