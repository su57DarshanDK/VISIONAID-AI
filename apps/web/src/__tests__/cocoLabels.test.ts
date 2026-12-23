import { describe, expect, it } from 'vitest';
import { COCO_CLASS_COUNT, COCO_LABELS, getCocoLabel } from '../services/detection/cocoLabels';

describe('cocoLabels', () => {
  it('contains exactly 80 labels', () => {
    expect(COCO_LABELS).toHaveLength(80);
    expect(COCO_CLASS_COUNT).toBe(80);
  });

  it('has only non-empty string labels', () => {
    for (const label of COCO_LABELS) {
      expect(typeof label).toBe('string');
      expect(label.trim().length).toBeGreaterThan(0);
    }
  });

  it('contains unique labels with no duplicates', () => {
    const uniqueLabels = new Set(COCO_LABELS);
    expect(uniqueLabels.size).toBe(COCO_LABELS.length);
  });

  it('maps expected key COCO indexes accurately', () => {
    expect(getCocoLabel(0)).toBe('person');
    expect(getCocoLabel(1)).toBe('bicycle');
    expect(getCocoLabel(2)).toBe('car');
    expect(getCocoLabel(56)).toBe('chair');
    expect(getCocoLabel(63)).toBe('laptop');
  });

  it('returns undefined for negative indexes', () => {
    expect(getCocoLabel(-1)).toBeUndefined();
    expect(getCocoLabel(-100)).toBeUndefined();
  });

  it('returns undefined for out-of-range indexes', () => {
    expect(getCocoLabel(80)).toBeUndefined();
    expect(getCocoLabel(999)).toBeUndefined();
  });

  it('returns undefined for decimal and invalid numeric indexes', () => {
    expect(getCocoLabel(0.5)).toBeUndefined();
    expect(getCocoLabel(56.1)).toBeUndefined();
    expect(getCocoLabel(Number.NaN)).toBeUndefined();
    expect(getCocoLabel(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(getCocoLabel(Number.NEGATIVE_INFINITY)).toBeUndefined();
  });
});
