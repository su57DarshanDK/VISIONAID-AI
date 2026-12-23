import type { ModelColorOrder } from './detectionTypes';

export const DEFAULT_INPUT_WIDTH = 416;
export const DEFAULT_INPUT_HEIGHT = 416;
export const DEFAULT_LETTERBOX_PAD_VALUE = 114;

/**
 * Transformation metadata describing how a source image was proportionally
 * resized and centered inside the model's fixed input tensor dimensions.
 */
export interface LetterboxMetadata {
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly inputWidth: number;
  readonly inputHeight: number;
  readonly scale: number;
  readonly resizedWidth: number;
  readonly resizedHeight: number;
  readonly padX: number;
  readonly padY: number;
}

/**
 * Configuration options for canvas preprocessing.
 *
 * `colorOrder` is intentionally required so callers explicitly declare `'RGB'`
 * or `'BGR'` until verified against a labeled reference image.
 */
export interface PreprocessOptions {
  readonly colorOrder: ModelColorOrder;
  readonly inputWidth?: number;
  readonly inputHeight?: number;
  readonly padValue?: number;
  readonly targetBuffer?: Float32Array;
  readonly scratchCanvas?: HTMLCanvasElement;
}

/**
 * Result of preprocessing a canvas image source into an NCHW Float32 tensor.
 */
export interface PreprocessResult {
  readonly tensorData: Float32Array;
  readonly shape: readonly [1, 3, number, number];
  readonly colorOrder: ModelColorOrder;
  readonly letterbox: LetterboxMetadata;
}

function assertPositiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number, received ${value}.`);
  }
}

function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer, received ${value}.`);
  }
}

function assertValidPadValue(padValue: number): void {
  if (!Number.isFinite(padValue) || padValue < 0 || padValue > 255) {
    throw new RangeError(`padValue must be a finite number in [0, 255], received ${padValue}.`);
  }
}

/**
 * Computes proportional letterbox resizing and centering metadata for fitting
 * `(sourceWidth, sourceHeight)` into `(inputWidth, inputHeight)`.
 */
export function computeLetterboxMetadata(
  sourceWidth: number,
  sourceHeight: number,
  inputWidth: number = DEFAULT_INPUT_WIDTH,
  inputHeight: number = DEFAULT_INPUT_HEIGHT,
): LetterboxMetadata {
  assertPositiveFinite(sourceWidth, 'sourceWidth');
  assertPositiveFinite(sourceHeight, 'sourceHeight');
  assertPositiveInteger(inputWidth, 'inputWidth');
  assertPositiveInteger(inputHeight, 'inputHeight');

  const scale = Math.min(inputWidth / sourceWidth, inputHeight / sourceHeight);
  const resizedWidth = Math.min(inputWidth, Math.max(1, Math.round(sourceWidth * scale)));
  const resizedHeight = Math.min(inputHeight, Math.max(1, Math.round(sourceHeight * scale)));
  const padX = Math.floor((inputWidth - resizedWidth) / 2);
  const padY = Math.floor((inputHeight - resizedHeight) / 2);

  return {
    sourceWidth,
    sourceHeight,
    inputWidth,
    inputHeight,
    scale,
    resizedWidth,
    resizedHeight,
    padX,
    padY,
  };
}

/**
 * Packs interleaved RGBA pixel bytes into an unnormalized `[0, 255]` NCHW
 * `Float32Array` using the specified `RGB` or `BGR` channel order.
 *
 * Pass `targetBuffer` to reuse an existing allocation across frames.
 */
export function packRgbaToNchwFloat32(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  colorOrder: ModelColorOrder,
  targetBuffer?: Float32Array,
): Float32Array {
  assertPositiveInteger(width, 'width');
  assertPositiveInteger(height, 'height');

  if (colorOrder !== 'RGB' && colorOrder !== 'BGR') {
    throw new RangeError(`Unsupported colorOrder: ${String(colorOrder)}.`);
  }

  const pixelCount = width * height;
  const expectedRgbaLength = pixelCount * 4;
  if (rgba.length !== expectedRgbaLength) {
    throw new RangeError(
      `RGBA buffer length mismatch: expected ${expectedRgbaLength}, received ${rgba.length}.`,
    );
  }

  const expectedTensorLength = pixelCount * 3;
  const output = targetBuffer ?? new Float32Array(expectedTensorLength);
  if (output.length !== expectedTensorLength) {
    throw new RangeError(
      `targetBuffer length mismatch: expected ${expectedTensorLength}, received ${output.length}.`,
    );
  }

  const plane0Offset = 0;
  const plane1Offset = pixelCount;
  const plane2Offset = pixelCount * 2;
  const isBgr = colorOrder === 'BGR';

  for (let i = 0; i < pixelCount; i++) {
    const src = i * 4;
    const r = rgba[src] ?? 0;
    const g = rgba[src + 1] ?? 0;
    const b = rgba[src + 2] ?? 0;

    if (isBgr) {
      output[plane0Offset + i] = b;
      output[plane1Offset + i] = g;
      output[plane2Offset + i] = r;
    } else {
      output[plane0Offset + i] = r;
      output[plane1Offset + i] = g;
      output[plane2Offset + i] = b;
    }
  }

  return output;
}

/**
 * Resizes and centers an `HTMLCanvasElement` into an NCHW `Float32Array`
 * suitable for YOLOX-style object detection models.
 *
 * Pixel values remain in `[0, 255]` (no normalization). Provide
 * `scratchCanvas` and `targetBuffer` to minimize per-frame allocations.
 */
export function preprocessCanvas(
  source: HTMLCanvasElement,
  options: PreprocessOptions,
): PreprocessResult {
  if (!source) {
    throw new TypeError('source canvas must be provided.');
  }

  const inputWidth = options.inputWidth ?? DEFAULT_INPUT_WIDTH;
  const inputHeight = options.inputHeight ?? DEFAULT_INPUT_HEIGHT;
  const padValue = options.padValue ?? DEFAULT_LETTERBOX_PAD_VALUE;
  assertValidPadValue(padValue);

  const letterbox = computeLetterboxMetadata(source.width, source.height, inputWidth, inputHeight);

  const scratch = options.scratchCanvas ?? document.createElement('canvas');
  if (scratch.width !== inputWidth) {
    scratch.width = inputWidth;
  }
  if (scratch.height !== inputHeight) {
    scratch.height = inputHeight;
  }

  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not acquire 2D rendering context for preprocessing canvas.');
  }

  const roundedPad = Math.round(padValue);
  ctx.fillStyle = `rgb(${roundedPad}, ${roundedPad}, ${roundedPad})`;
  ctx.fillRect(0, 0, inputWidth, inputHeight);

  ctx.drawImage(
    source,
    0,
    0,
    source.width,
    source.height,
    letterbox.padX,
    letterbox.padY,
    letterbox.resizedWidth,
    letterbox.resizedHeight,
  );

  const imageData = ctx.getImageData(0, 0, inputWidth, inputHeight);
  const tensorData = packRgbaToNchwFloat32(
    imageData.data,
    inputWidth,
    inputHeight,
    options.colorOrder,
    options.targetBuffer,
  );

  return {
    tensorData,
    shape: [1, 3, inputHeight, inputWidth],
    colorOrder: options.colorOrder,
    letterbox,
  };
}
