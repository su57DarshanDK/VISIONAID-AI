import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_INPUT_HEIGHT,
  DEFAULT_INPUT_WIDTH,
  DEFAULT_LETTERBOX_PAD_VALUE,
  computeLetterboxMetadata,
  packRgbaToNchwFloat32,
  preprocessCanvas,
} from '../services/detection/preprocess';

describe('preprocess', () => {
  describe('computeLetterboxMetadata', () => {
    it('resizes landscape images proportionally and pads vertically', () => {
      const meta = computeLetterboxMetadata(832, 416);
      expect(meta.inputWidth).toBe(DEFAULT_INPUT_WIDTH);
      expect(meta.inputHeight).toBe(DEFAULT_INPUT_HEIGHT);
      expect(meta.scale).toBeCloseTo(0.5);
      expect(meta.resizedWidth).toBe(416);
      expect(meta.resizedHeight).toBe(208);
      expect(meta.padX).toBe(0);
      expect(meta.padY).toBe(104);
    });

    it('resizes portrait images proportionally and pads horizontally', () => {
      const meta = computeLetterboxMetadata(300, 600);
      expect(meta.scale).toBeCloseTo(416 / 600);
      expect(meta.resizedHeight).toBe(416);
      expect(meta.resizedWidth).toBe(208);
      expect(meta.padX).toBe(104);
      expect(meta.padY).toBe(0);
    });

    it('handles square images with zero padding', () => {
      const meta = computeLetterboxMetadata(416, 416);
      expect(meta.scale).toBe(1);
      expect(meta.resizedWidth).toBe(416);
      expect(meta.resizedHeight).toBe(416);
      expect(meta.padX).toBe(0);
      expect(meta.padY).toBe(0);
    });

    it('rejects zero, negative, and non-finite dimensions', () => {
      expect(() => computeLetterboxMetadata(0, 416)).toThrow(RangeError);
      expect(() => computeLetterboxMetadata(416, -10)).toThrow(RangeError);
      expect(() => computeLetterboxMetadata(Number.NaN, 416)).toThrow(RangeError);
      expect(() => computeLetterboxMetadata(416, Number.POSITIVE_INFINITY)).toThrow(RangeError);
      expect(() => computeLetterboxMetadata(416, 416, 0, 416)).toThrow(RangeError);
      expect(() => computeLetterboxMetadata(416, 416, 416, 416.5)).toThrow(RangeError);
    });
  });

  describe('packRgbaToNchwFloat32', () => {
    it('packs pixels in RGB NCHW order without normalizing [0, 255]', () => {
      // 2x1 image: pixel 0 = (10, 20, 30, 255), pixel 1 = (200, 150, 100, 255)
      const rgba = new Uint8ClampedArray([10, 20, 30, 255, 200, 150, 100, 255]);
      const tensor = packRgbaToNchwFloat32(rgba, 2, 1, 'RGB');

      expect(tensor).toBeInstanceOf(Float32Array);
      expect(Array.from(tensor)).toEqual([10, 200, 20, 150, 30, 100]);
    });

    it('packs pixels in BGR NCHW order when configured', () => {
      const rgba = new Uint8ClampedArray([10, 20, 30, 255, 200, 150, 100, 255]);
      const tensor = packRgbaToNchwFloat32(rgba, 2, 1, 'BGR');

      expect(Array.from(tensor)).toEqual([30, 100, 20, 150, 10, 200]);
    });

    it('reuses a provided targetBuffer without allocating a new Float32Array', () => {
      const rgba = new Uint8ClampedArray([114, 114, 114, 255]);
      const buffer = new Float32Array(3);
      const result = packRgbaToNchwFloat32(rgba, 1, 1, 'RGB', buffer);

      expect(result).toBe(buffer);
      expect(Array.from(result)).toEqual([114, 114, 114]);
    });

    it('rejects mismatched RGBA or target buffer lengths', () => {
      expect(() => packRgbaToNchwFloat32(new Uint8ClampedArray(3), 1, 1, 'RGB')).toThrow(
        RangeError,
      );
      expect(() =>
        packRgbaToNchwFloat32(new Uint8ClampedArray(4), 1, 1, 'RGB', new Float32Array(2)),
      ).toThrow(RangeError);
    });
  });

  describe('preprocessCanvas', () => {
    function createMockScratchCanvas(width: number, height: number, fillValue = 114) {
      const rgba = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        rgba[i * 4] = fillValue;
        rgba[i * 4 + 1] = fillValue;
        rgba[i * 4 + 2] = fillValue;
        rgba[i * 4 + 3] = 255;
      }

      const ctx = {
        fillStyle: '',
        fillRect: vi.fn(),
        drawImage: vi.fn(),
        getImageData: vi.fn().mockReturnValue({ data: rgba, width, height }),
      };

      const canvas = {
        width: 0,
        height: 0,
        getContext: vi.fn().mockReturnValue(ctx),
      } as unknown as HTMLCanvasElement;

      return { canvas, ctx };
    }

    it('fills padding with RGB 114, centers the resized frame, and returns tensor + metadata', () => {
      const source = { width: 1080, height: 1920 } as HTMLCanvasElement;
      const { canvas: scratch, ctx } = createMockScratchCanvas(
        DEFAULT_INPUT_WIDTH,
        DEFAULT_INPUT_HEIGHT,
        DEFAULT_LETTERBOX_PAD_VALUE,
      );
      const targetBuffer = new Float32Array(3 * DEFAULT_INPUT_WIDTH * DEFAULT_INPUT_HEIGHT);

      const result = preprocessCanvas(source, {
        colorOrder: 'BGR',
        scratchCanvas: scratch,
        targetBuffer,
      });

      expect(ctx.fillStyle).toBe('rgb(114, 114, 114)');
      expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 416, 416);
      expect(ctx.drawImage).toHaveBeenCalledWith(
        source,
        0,
        0,
        1080,
        1920,
        result.letterbox.padX,
        result.letterbox.padY,
        result.letterbox.resizedWidth,
        result.letterbox.resizedHeight,
      );
      expect(result.shape).toEqual([1, 3, 416, 416]);
      expect(result.colorOrder).toBe('BGR');
      expect(result.tensorData).toBe(targetBuffer);
      expect(result.tensorData.length).toBe(3 * 416 * 416);
      expect(result.tensorData[0]).toBe(114);
      expect(result.letterbox.sourceWidth).toBe(1080);
      expect(result.letterbox.sourceHeight).toBe(1920);
      expect(result.letterbox.padY).toBe(0);
      expect(result.letterbox.padX).toBeGreaterThan(0);
    });

    it('rejects invalid source canvas dimensions and invalid padValue', () => {
      const invalidSource = { width: 0, height: 480 } as HTMLCanvasElement;
      expect(() => preprocessCanvas(invalidSource, { colorOrder: 'RGB' })).toThrow(RangeError);

      const validSource = { width: 640, height: 480 } as HTMLCanvasElement;
      expect(() => preprocessCanvas(validSource, { colorOrder: 'RGB', padValue: 300 })).toThrow(
        RangeError,
      );
    });
  });
});
