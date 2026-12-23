import { describe, expect, it } from 'vitest';
import { mapBoxToObjectCover } from '../services/detection/overlayMapping';

describe('mapBoxToObjectCover', () => {
  it('maps box directly when video and container aspect ratios match', () => {
    const rect = mapBoxToObjectCover(
      { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
      1000,
      1000,
      400,
      400,
    );
    expect(rect).toEqual({ left: 25, top: 25, width: 50, height: 50 });
  });

  it('accounts for horizontal cropping when landscape video fills portrait container', () => {
    // Source 16:9 (1600x900) inside 300x600 (1:2) container
    // renderedHeight=600, renderedWidth=600*(16/9)=1066.6667, offsetX=383.3333
    const rect = mapBoxToObjectCover(
      { x: 0.4, y: 0.25, width: 0.2, height: 0.5 },
      1600,
      900,
      300,
      600,
    );
    expect(rect).not.toBeNull();
    expect(rect!.left).toBeCloseTo(14.44, 1);
    expect(rect!.top).toBeCloseTo(25, 1);
    expect(rect!.width).toBeCloseTo(71.11, 1);
    expect(rect!.height).toBeCloseTo(50, 1);
  });

  it('accounts for vertical cropping when portrait video fills landscape container', () => {
    // Source 1:2 (500x1000) inside 400x400 (1:1) container
    // renderedWidth=400, renderedHeight=800, offsetY=200
    const rect = mapBoxToObjectCover(
      { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
      500,
      1000,
      400,
      400,
    );
    expect(rect).not.toBeNull();
    expect(rect!.left).toBeCloseTo(25, 1);
    expect(rect!.top).toBeCloseTo(0, 1);
    expect(rect!.width).toBeCloseTo(50, 1);
    expect(rect!.height).toBeCloseTo(100, 1);
  });

  it('returns null for boxes cropped completely outside visible area or invalid dimensions', () => {
    expect(
      mapBoxToObjectCover({ x: 0, y: 0, width: 0.05, height: 0.1 }, 1600, 900, 300, 600),
    ).toBeNull();
    expect(
      mapBoxToObjectCover({ x: 0.2, y: 0.2, width: 0.3, height: 0.3 }, 0, 900, 300, 600),
    ).toBeNull();
  });
});
