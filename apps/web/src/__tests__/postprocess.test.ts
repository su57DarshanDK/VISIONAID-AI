import { describe, expect, it } from 'vitest';
import { computeLetterboxMetadata } from '../services/detection/preprocess';
import {
  DEFAULT_STRIDES,
  buildYoloxGrid,
  clampProbability,
  classAwareNms,
  computeExpectedPredictions,
  computeIoU,
  decodeYoloxOutput,
} from '../services/detection/postprocess';
import type { Detection } from '../services/detection/detectionTypes';

const ROW_WIDTH = 85;
const TOTAL_PREDICTIONS = 3549;

function createEmptyOutput(): Float32Array {
  return new Float32Array(TOTAL_PREDICTIONS * ROW_WIDTH);
}

function writePrediction(
  output: Float32Array,
  anchorIndex: number,
  rawX: number,
  rawY: number,
  rawW: number,
  rawH: number,
  objectness: number,
  classId: number,
  classProb: number,
): void {
  const base = anchorIndex * ROW_WIDTH;
  output[base] = rawX;
  output[base + 1] = rawY;
  output[base + 2] = rawW;
  output[base + 3] = rawH;
  output[base + 4] = objectness;
  output[base + 5 + classId] = classProb;
}

describe('postprocess (synthetic deterministic tensors)', () => {
  it('validates expected prediction count and stride-level offsets', () => {
    expect(computeExpectedPredictions(416, 416, DEFAULT_STRIDES)).toBe(3549);

    const grid = buildYoloxGrid(416, 416, DEFAULT_STRIDES);
    expect(grid).toHaveLength(3549);

    // Stride 8: 52x52 (0..2703)
    expect(grid[0]).toEqual({ gridX: 0, gridY: 0, stride: 8 });
    expect(grid[51]).toEqual({ gridX: 51, gridY: 0, stride: 8 });
    expect(grid[52]).toEqual({ gridX: 0, gridY: 1, stride: 8 });
    expect(grid[2703]).toEqual({ gridX: 51, gridY: 51, stride: 8 });

    // Stride 16: 26x26 (2704..3379)
    expect(grid[2704]).toEqual({ gridX: 0, gridY: 0, stride: 16 });
    expect(grid[3379]).toEqual({ gridX: 25, gridY: 25, stride: 16 });

    // Stride 32: 13x13 (3380..3548)
    expect(grid[3380]).toEqual({ gridX: 0, gridY: 0, stride: 32 });
    expect(grid[3548]).toEqual({ gridX: 12, gridY: 12, stride: 32 });
  });

  it('clamps already-activated probabilities into [0, 1] without applying sigmoid', () => {
    expect(clampProbability(-5.96e-8)).toBe(0);
    expect(clampProbability(0.5)).toBe(0.5);
    expect(clampProbability(1.2)).toBe(1);
    expect(clampProbability(Number.NaN)).toBe(0);
    expect(clampProbability(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('decodes grid position, exp(w/h), confidence, and restores letterbox coordinates', () => {
    const output = createEmptyOutput();
    const letterbox = computeLetterboxMetadata(832, 416); // scale=0.5, padX=0, padY=104, resized=416x208

    // Place anchor on stride 32 at gridX=6, gridY=6 -> center at (6.5*32, 6.5*32) = (208, 208)
    // Width = exp(ln(104/32)) * 32 = 104, Height = exp(ln(104/32)) * 32 = 104
    const anchorIndex = 3380 + 6 * 13 + 6;
    const rawW = Math.log(104 / 32);
    const rawH = Math.log(104 / 32);
    writePrediction(output, anchorIndex, 0.5, 0.5, rawW, rawH, 0.8, 0, 0.9); // person

    const detections = decodeYoloxOutput(output, letterbox, { confidenceThreshold: 0.5 });
    expect(detections).toHaveLength(1);
    const det = detections[0]!;
    expect(det.classId).toBe(0);
    expect(det.label).toBe('person');
    expect(det.confidence).toBeCloseTo(0.72, 5);

    // Input box: x1=156, y1=156, x2=260, y2=260
    // After unpad (padX=0, padY=104) & /0.5: src x=[312..520], y=[104..312]
    // Normalized by 832x416: x=0.375, y=0.25, w=0.25, h=0.5
    expect(det.box.x).toBeCloseTo(0.375, 4);
    expect(det.box.y).toBeCloseTo(0.25, 4);
    expect(det.box.width).toBeCloseTo(0.25, 4);
    expect(det.box.height).toBeCloseTo(0.5, 4);
  });

  it('filters detections below confidenceThreshold and returns empty array for empty output', () => {
    const letterbox = computeLetterboxMetadata(416, 416);
    const empty = createEmptyOutput();
    expect(decodeYoloxOutput(empty, letterbox)).toEqual([]);

    writePrediction(empty, 0, 0.5, 0.5, 0, 0, 0.5, 2, 0.4); // conf=0.20
    expect(decodeYoloxOutput(empty, letterbox, { confidenceThreshold: 0.25 })).toEqual([]);
    expect(decodeYoloxOutput(empty, letterbox, { confidenceThreshold: 0.19 })).toHaveLength(1);
  });

  it('computes IoU accurately', () => {
    const a = { x: 0, y: 0, width: 0.5, height: 0.5 };
    const b = { x: 0.25, y: 0, width: 0.5, height: 0.5 };
    // Intersection = 0.25*0.5 = 0.125; Union = 0.25+0.25-0.125 = 0.375; IoU = 1/3
    expect(computeIoU(a, b)).toBeCloseTo(1 / 3, 5);
    expect(computeIoU(a, { x: 0.6, y: 0.6, width: 0.2, height: 0.2 })).toBe(0);
  });

  it('suppresses overlapping same-class detections, preserves different classes, and enforces maxDetections', () => {
    const baseBox = { x: 0.2, y: 0.2, width: 0.4, height: 0.4 };
    const candidates: Detection[] = [
      { id: '1', classId: 0, label: 'person', confidence: 0.9, box: baseBox },
      {
        id: '2',
        classId: 0,
        label: 'person',
        confidence: 0.7,
        box: { x: 0.22, y: 0.22, width: 0.4, height: 0.4 },
      },
      { id: '3', classId: 56, label: 'chair', confidence: 0.8, box: baseBox },
      {
        id: '4',
        classId: 63,
        label: 'laptop',
        confidence: 0.6,
        box: { x: 0.7, y: 0.7, width: 0.2, height: 0.2 },
      },
    ];

    const kept = classAwareNms(candidates, 0.45, 10);
    expect(kept.map((d) => d.id)).toEqual(['1', '3', '4']);

    const capped = classAwareNms(candidates, 0.45, 2);
    expect(capped.map((d) => d.id)).toEqual(['1', '3']);
  });

  it('rejects invalid shapes, bad strides, bad class counts, and skips non-finite rows', () => {
    const letterbox = computeLetterboxMetadata(416, 416);

    expect(() => decodeYoloxOutput(new Float32Array(10), letterbox)).toThrow(RangeError);
    expect(() => decodeYoloxOutput(createEmptyOutput(), letterbox, { numClasses: 10 })).toThrow(
      RangeError,
    );
    expect(() => decodeYoloxOutput(createEmptyOutput(), letterbox, { strides: [7] })).toThrow(
      RangeError,
    );
    expect(() =>
      decodeYoloxOutput(createEmptyOutput(), letterbox, { confidenceThreshold: 1.5 }),
    ).toThrow(RangeError);

    const output = createEmptyOutput();
    // Row 0 has NaN objectness; row 1 has overflowing width logit; row 2 is valid
    writePrediction(output, 0, 0.5, 0.5, 1, 1, Number.NaN, 0, 0.9);
    writePrediction(output, 1, 0.5, 0.5, 50, 1, 0.9, 0, 0.9);
    writePrediction(output, 2, 0.5, 0.5, 1, 1, 0.9, 56, 0.8);

    const detections = decodeYoloxOutput(output, letterbox, { confidenceThreshold: 0.5 });
    expect(detections).toHaveLength(1);
    expect(detections[0]?.label).toBe('chair');
  });
});
