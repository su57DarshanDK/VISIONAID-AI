import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEPTH_INPUT_SIZE,
  IMAGENET_MEAN,
  IMAGENET_STD,
  computeDepthTransform,
  packRgbaToNormalizedRgbNchw,
} from '../services/depth/depthPreprocessor';

describe('depthPreprocessor', () => {
  it('computes aspect-preserving transform metadata and validates multiple-of-14 dims', () => {
    const meta = computeDepthTransform(1008, 504, 252, 252, 14);
    expect(meta.scale).toBeCloseTo(0.25);
    expect(meta.resizedWidth).toBe(252);
    expect(meta.resizedHeight).toBe(126);
    expect(meta.padX).toBe(0);
    expect(meta.padY).toBe(63);

    expect(() => computeDepthTransform(640, 480, 250, 250, 14)).toThrow(RangeError);
    expect(() => computeDepthTransform(0, 480, DEFAULT_DEPTH_INPUT_SIZE)).toThrow(RangeError);
  });

  it('normalizes RGB pixels with ImageNet mean/std in NCHW layout and reuses targetBuffer', () => {
    // 1x1 white pixel (255, 255, 255, 255)
    const rgba = new Uint8ClampedArray([255, 255, 255, 255]);
    const buf = new Float32Array(3);
    const out = packRgbaToNormalizedRgbNchw(rgba, 1, 1, IMAGENET_MEAN, IMAGENET_STD, buf);

    expect(out).toBe(buf);
    expect(out[0]).toBeCloseTo((1 - 0.485) / 0.229, 5);
    expect(out[1]).toBeCloseTo((1 - 0.456) / 0.224, 5);
    expect(out[2]).toBeCloseTo((1 - 0.406) / 0.225, 5);

    expect(() => packRgbaToNormalizedRgbNchw(new Uint8ClampedArray(3), 1, 1)).toThrow(RangeError);
  });
});
