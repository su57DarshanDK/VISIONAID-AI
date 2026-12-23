import type { DepthTransformMetadata } from './depthTypes';

export const DEFAULT_DEPTH_INPUT_SIZE = 252; // 18 * 14 (verified dynamic ViT-S/14 multiple)
export const DEFAULT_DEPTH_MULTIPLE_OF = 14;
export const IMAGENET_MEAN: readonly [number, number, number] = [0.485, 0.456, 0.406];
export const IMAGENET_STD: readonly [number, number, number] = [0.229, 0.224, 0.225];
export const DEFAULT_DEPTH_PAD_RGB: readonly [number, number, number] = [0, 0, 0];

export interface DepthPreprocessOptions {
  readonly inputWidth?: number;
  readonly inputHeight?: number;
  readonly multipleOf?: number;
  readonly imageMean?: readonly [number, number, number];
  readonly imageStd?: readonly [number, number, number];
  readonly padValueRgb?: readonly [number, number, number];
  readonly targetBuffer?: Float32Array;
  readonly scratchCanvas?: HTMLCanvasElement;
}

export interface DepthPreprocessResult {
  readonly tensorData: Float32Array;
  readonly shape: readonly [1, 3, number, number];
  readonly transform: DepthTransformMetadata;
}

function validateDimension(value: number, name: string, multipleOf: number): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer, received ${value}.`);
  }
  if (value % multipleOf !== 0) {
    throw new RangeError(`${name} (${value}) must be a multiple of ${multipleOf}.`);
  }
}

export function computeDepthTransform(
  sourceWidth: number,
  sourceHeight: number,
  inputWidth: number = DEFAULT_DEPTH_INPUT_SIZE,
  inputHeight: number = DEFAULT_DEPTH_INPUT_SIZE,
  multipleOf: number = DEFAULT_DEPTH_MULTIPLE_OF,
): DepthTransformMetadata {
  if (!Number.isFinite(sourceWidth) || sourceWidth <= 0) {
    throw new RangeError(`sourceWidth must be positive finite, received ${sourceWidth}.`);
  }
  if (!Number.isFinite(sourceHeight) || sourceHeight <= 0) {
    throw new RangeError(`sourceHeight must be positive finite, received ${sourceHeight}.`);
  }
  validateDimension(inputWidth, 'inputWidth', multipleOf);
  validateDimension(inputHeight, 'inputHeight', multipleOf);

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
 * Normalizes interleaved RGBA bytes into RGB NCHW `Float32Array` using
 * `(pixel / 255 - mean[c]) / std[c]` per Depth Anything V2's verified
 * `preprocessor_config.json`.
 */
export function packRgbaToNormalizedRgbNchw(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  imageMean: readonly [number, number, number] = IMAGENET_MEAN,
  imageStd: readonly [number, number, number] = IMAGENET_STD,
  targetBuffer?: Float32Array,
): Float32Array {
  const pixelCount = width * height;
  if (rgba.length !== pixelCount * 4) {
    throw new RangeError(
      `RGBA length mismatch: expected ${pixelCount * 4}, received ${rgba.length}.`,
    );
  }

  const expectedLen = pixelCount * 3;
  const output = targetBuffer ?? new Float32Array(expectedLen);
  if (output.length !== expectedLen) {
    throw new RangeError(
      `targetBuffer length mismatch: expected ${expectedLen}, received ${output.length}.`,
    );
  }

  const meanR = imageMean[0];
  const meanG = imageMean[1];
  const meanB = imageMean[2];
  const invStdR = 1 / imageStd[0];
  const invStdG = 1 / imageStd[1];
  const invStdB = 1 / imageStd[2];
  const inv255 = 1 / 255;

  const gOffset = pixelCount;
  const bOffset = pixelCount * 2;

  for (let i = 0; i < pixelCount; i++) {
    const src = i * 4;
    output[i] = ((rgba[src] ?? 0) * inv255 - meanR) * invStdR;
    output[gOffset + i] = ((rgba[src + 1] ?? 0) * inv255 - meanG) * invStdG;
    output[bOffset + i] = ((rgba[src + 2] ?? 0) * inv255 - meanB) * invStdB;
  }

  return output;
}

export function preprocessDepthCanvas(
  source: HTMLCanvasElement,
  options: DepthPreprocessOptions = {},
): DepthPreprocessResult {
  if (!source) {
    throw new TypeError('source canvas must be provided.');
  }

  const inputWidth = options.inputWidth ?? DEFAULT_DEPTH_INPUT_SIZE;
  const inputHeight = options.inputHeight ?? DEFAULT_DEPTH_INPUT_SIZE;
  const multipleOf = options.multipleOf ?? DEFAULT_DEPTH_MULTIPLE_OF;
  const mean = options.imageMean ?? IMAGENET_MEAN;
  const std = options.imageStd ?? IMAGENET_STD;
  const padRgb = options.padValueRgb ?? DEFAULT_DEPTH_PAD_RGB;

  const transform = computeDepthTransform(
    source.width,
    source.height,
    inputWidth,
    inputHeight,
    multipleOf,
  );

  const scratch = options.scratchCanvas ?? document.createElement('canvas');
  if (scratch.width !== inputWidth) scratch.width = inputWidth;
  if (scratch.height !== inputHeight) scratch.height = inputHeight;

  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not acquire 2D rendering context for depth preprocessing.');
  }

  ctx.fillStyle = `rgb(${padRgb[0]}, ${padRgb[1]}, ${padRgb[2]})`;
  ctx.fillRect(0, 0, inputWidth, inputHeight);
  ctx.drawImage(
    source,
    0,
    0,
    source.width,
    source.height,
    transform.padX,
    transform.padY,
    transform.resizedWidth,
    transform.resizedHeight,
  );

  const imageData = ctx.getImageData(0, 0, inputWidth, inputHeight);
  const tensorData = packRgbaToNormalizedRgbNchw(
    imageData.data,
    inputWidth,
    inputHeight,
    mean,
    std,
    options.targetBuffer,
  );

  return {
    tensorData,
    shape: [1, 3, inputHeight, inputWidth],
    transform,
  };
}
