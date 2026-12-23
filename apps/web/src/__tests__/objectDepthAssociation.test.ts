import { describe, expect, it } from 'vitest';
import {
  computeQuantile,
  mapNormalizedBoxToDepthRoi,
  sampleDepthRegion,
} from '../services/spatial/objectDepthAssociation';
import { computeDepthTransform } from '../services/depth/depthPreprocessor';
import type { DepthMap } from '../services/depth/depthTypes';

function makeDepthMap(
  width: number,
  height: number,
  fill: (x: number, y: number) => number,
  sourceWidth = width,
  sourceHeight = height,
  inputWidth = width,
  inputHeight = height,
): DepthMap {
  const total = width * height;
  const values = new Float32Array(total);
  const validMask = new Uint8Array(total);
  let validPixelCount = 0;
  let minValue = Number.POSITIVE_INFINITY;
  let maxValue = Number.NEGATIVE_INFINITY;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const v = fill(x, y);
      if (Number.isFinite(v)) {
        values[idx] = v;
        validMask[idx] = 1;
        validPixelCount += 1;
        if (v < minValue) minValue = v;
        if (v > maxValue) maxValue = v;
      } else {
        values[idx] = 0;
        validMask[idx] = 0;
      }
    }
  }

  return {
    frameId: 1,
    timestampMs: 1000,
    width,
    height,
    kind: 'relative-inverse',
    values,
    validMask,
    validPixelCount,
    minValue: validPixelCount > 0 ? minValue : 0,
    maxValue: validPixelCount > 0 ? maxValue : 0,
    modelId: 'test',
    inferenceTimeMs: 10,
    transform: computeDepthTransform(sourceWidth, sourceHeight, inputWidth, inputHeight, 14),
  };
}

describe('objectDepthAssociation', () => {
  it('computes linear interpolated quantiles accurately', () => {
    expect(computeQuantile([], 0.5)).toBeNull();
    expect(computeQuantile([10, 20, 30, 40], 0.25)).toBeCloseTo(17.5);
    expect(computeQuantile([10, 20, 30, 40], 0.5)).toBeCloseTo(25);
    expect(computeQuantile([10, 20, 30, 40], 0.75)).toBeCloseTo(32.5);
  });

  it('maps normalized boxes across different resolutions and letterbox padding', () => {
    // Source landscape 1008x504 -> input 252x252 (scale=0.25, resized=252x126, padX=0, padY=63)
    const map = makeDepthMap(252, 252, () => 2.0, 1008, 504, 252, 252);

    // Full-frame box should clip strictly inside unpadded vertical region [63, 189)
    const fullRoi = mapNormalizedBoxToDepthRoi({ x: 0, y: 0, width: 1, height: 1 }, map, 1.0);
    expect(fullRoi).toEqual({ x1: 0, y1: 63, x2: 252, y2: 189 });

    // Inner crop 0.5 trims 25% from each side of the unpadded region
    const innerRoi = mapNormalizedBoxToDepthRoi({ x: 0, y: 0, width: 1, height: 1 }, map, 0.5);
    expect(innerRoi).toEqual({ x1: 63, y1: 94, x2: 189, y2: 158 });
  });

  it('samples robustly using median and IQR, ignoring outer background and NaN/Infinity', () => {
    const map = makeDepthMap(28, 28, (x, y) => {
      // Background corners = 1.0, center foreground = 5.0 (with one NaN/Infinity hole at center!)
      if (x === 14 && y === 14) return Number.NaN;
      if (x === 13 && y === 14) return Number.POSITIVE_INFINITY;
      if (x >= 10 && x < 18 && y >= 10 && y < 18) return 5.0;
      return 1.0;
    });

    // Box spans [6..22) which includes background 1.0; innerCrop=0.5 narrows to [10..18)
    const roi = mapNormalizedBoxToDepthRoi(
      { x: 6 / 28, y: 6 / 28, width: 16 / 28, height: 16 / 28 },
      map,
      0.5,
    );
    const sample = sampleDepthRegion(map, roi);
    expect(sample.median).toBe(5.0);
    expect(sample.iqr).toBe(0);
    expect(sample.validPixelCount).toBe(62);
    expect(sample.totalRoiPixels).toBe(64);
    expect(sample.validPixelRatio).toBeCloseTo(62 / 64, 4);
  });

  it('supports very small objects by falling back to at least a 1x1 pixel ROI', () => {
    const map = makeDepthMap(28, 28, () => 3.5);
    const tinyRoi = mapNormalizedBoxToDepthRoi(
      { x: 0.5, y: 0.5, width: 0.005, height: 0.005 },
      map,
      0.6,
    );
    expect(tinyRoi).not.toBeNull();
    expect(tinyRoi!.x2 - tinyRoi!.x1).toBeGreaterThanOrEqual(1);
    expect(tinyRoi!.y2 - tinyRoi!.y1).toBeGreaterThanOrEqual(1);
    const sample = sampleDepthRegion(map, tinyRoi);
    expect(sample.median).toBe(3.5);
  });
});
