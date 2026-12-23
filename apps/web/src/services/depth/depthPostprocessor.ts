import type { DepthMap, DepthTransformMetadata, DepthValueKind } from './depthTypes';

export interface PostprocessDepthOptions {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly modelId: string;
  readonly inferenceTimeMs: number;
  readonly kind?: DepthValueKind;
}

/**
 * Validates and converts raw Depth Anything V2 output (`[1, H, W]` Float32Array)
 * into a structured `DepthMap`.
 *
 * Non-finite values (`NaN`, `Infinity`, `-Infinity`) are masked as invalid
 * (`validMask[i] = 0`, `values[i] = 0`). Raw relative inverse-depth semantics
 * are preserved — values are NEVER converted into meters.
 */
export function postprocessDepthOutput(
  data: unknown,
  dims: readonly number[],
  transform: DepthTransformMetadata,
  options: PostprocessDepthOptions,
): DepthMap {
  if (!(data instanceof Float32Array)) {
    throw new TypeError('Depth model output must be a Float32Array.');
  }

  if (dims.length !== 3 || dims[0] !== 1) {
    throw new RangeError(`Expected depth output dims [1, H, W], received [${dims.join(', ')}].`);
  }

  const height = dims[1];
  const width = dims[2];
  if (
    height === undefined ||
    width === undefined ||
    !Number.isInteger(height) ||
    !Number.isInteger(width) ||
    height <= 0 ||
    width <= 0
  ) {
    throw new RangeError(`Invalid depth spatial dimensions: ${String(height)}x${String(width)}.`);
  }

  const expectedLength = width * height;
  if (data.length !== expectedLength) {
    throw new RangeError(
      `Depth output length mismatch: expected ${expectedLength} (${width}x${height}), received ${data.length}.`,
    );
  }

  const values = new Float32Array(expectedLength);
  const validMask = new Uint8Array(expectedLength);
  let validPixelCount = 0;
  let minValue = Number.POSITIVE_INFINITY;
  let maxValue = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < expectedLength; i++) {
    const raw = data[i];
    if (raw !== undefined && Number.isFinite(raw)) {
      values[i] = raw;
      validMask[i] = 1;
      validPixelCount += 1;
      if (raw < minValue) minValue = raw;
      if (raw > maxValue) maxValue = raw;
    } else {
      values[i] = 0;
      validMask[i] = 0;
    }
  }

  if (validPixelCount === 0) {
    minValue = 0;
    maxValue = 0;
  }

  return {
    frameId: options.frameId,
    timestampMs: options.timestampMs,
    width,
    height,
    kind: options.kind ?? 'relative-inverse',
    values,
    validMask,
    validPixelCount,
    minValue,
    maxValue,
    modelId: options.modelId,
    inferenceTimeMs: options.inferenceTimeMs,
    transform,
  };
}
