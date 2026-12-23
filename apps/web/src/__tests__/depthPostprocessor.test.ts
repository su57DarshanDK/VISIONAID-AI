import { describe, expect, it } from 'vitest';
import { normalizeDepthMapTo01, relativeDepthToRgb } from '../services/depth/depthMapUtils';
import { postprocessDepthOutput } from '../services/depth/depthPostprocessor';
import { computeDepthTransform } from '../services/depth/depthPreprocessor';

describe('depthPostprocessor and depthMapUtils', () => {
  it('validates dims, masks NaN/Infinity, and preserves relative-inverse semantics', () => {
    const transform = computeDepthTransform(28, 28, 28, 28, 14);
    const raw = new Float32Array([1.0, Number.NaN, Number.POSITIVE_INFINITY, 5.0]);
    const smallTransform = { ...transform, inputWidth: 2, inputHeight: 2 };

    const map = postprocessDepthOutput(raw, [1, 2, 2], smallTransform, {
      frameId: 1,
      timestampMs: 1000,
      modelId: 'test',
      inferenceTimeMs: 50,
    });

    expect(map.kind).toBe('relative-inverse');
    expect(map.validPixelCount).toBe(2);
    expect(Array.from(map.validMask)).toEqual([1, 0, 0, 1]);
    expect(map.minValue).toBe(1.0);
    expect(map.maxValue).toBe(5.0);

    const norm = normalizeDepthMapTo01(map);
    expect(norm[0]).toBe(0);
    expect(norm[3]).toBe(1);
    expect(relativeDepthToRgb(0, false)).toEqual([15, 23, 42]);
  });

  it('rejects non-Float32Array and invalid shapes', () => {
    const transform = computeDepthTransform(28, 28, 28, 28, 14);
    expect(() =>
      postprocessDepthOutput([1, 2, 3, 4], [1, 2, 2], transform, {
        frameId: 1,
        timestampMs: 0,
        modelId: 't',
        inferenceTimeMs: 0,
      }),
    ).toThrow(TypeError);

    expect(() =>
      postprocessDepthOutput(new Float32Array(4), [1, 1, 2, 2], transform, {
        frameId: 1,
        timestampMs: 0,
        modelId: 't',
        inferenceTimeMs: 0,
      }),
    ).toThrow(RangeError);
  });
});
