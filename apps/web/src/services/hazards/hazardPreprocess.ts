export const HAZARD_INPUT_WIDTH = 416 as const;
export const HAZARD_INPUT_HEIGHT = 416 as const;
export const HAZARD_PAD_VALUE = 114 as const;

export interface HazardLetterboxMetadata {
  readonly originalWidth: number;
  readonly originalHeight: number;
  readonly inputWidth: 416;
  readonly inputHeight: 416;
  readonly scale: number;
  readonly padLeft: number;
  readonly padTop: number;
  readonly resizedWidth: number;
  readonly resizedHeight: number;
}

export interface HazardPreprocessResult {
  readonly tensor: Float32Array;
  readonly dims: readonly [1, 3, 416, 416];
  readonly metadata: HazardLetterboxMetadata;
}

export function computeHazardLetterbox(
  originalWidth: number,
  originalHeight: number,
): HazardLetterboxMetadata {
  if (
    !Number.isFinite(originalWidth) ||
    !Number.isFinite(originalHeight) ||
    originalWidth <= 0 ||
    originalHeight <= 0
  ) {
    throw new Error(`Invalid hazard source dimensions: ${originalWidth}x${originalHeight}`);
  }
  const scale = Math.min(HAZARD_INPUT_WIDTH / originalWidth, HAZARD_INPUT_HEIGHT / originalHeight);
  const resizedWidth = Math.max(1, Math.round(originalWidth * scale));
  const resizedHeight = Math.max(1, Math.round(originalHeight * scale));
  const padLeft = Math.floor((HAZARD_INPUT_WIDTH - resizedWidth) / 2);
  const padTop = Math.floor((HAZARD_INPUT_HEIGHT - resizedHeight) / 2);

  return {
    originalWidth,
    originalHeight,
    inputWidth: HAZARD_INPUT_WIDTH,
    inputHeight: HAZARD_INPUT_HEIGHT,
    scale,
    padLeft,
    padTop,
    resizedWidth,
    resizedHeight,
  };
}

/**
 * Converts RGBA pixel data into a YOLOX-Tiny `[1, 3, 416, 416]` BGR Float32
 * tensor in `[0, 255]` range with letterbox padding `114`.
 */
export function preprocessRgbaForHazardModel(
  rgba: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  reusableBuffer?: Float32Array,
): HazardPreprocessResult {
  const expectedBytes = sourceWidth * sourceHeight * 4;
  if (rgba.length !== expectedBytes) {
    throw new Error(`RGBA buffer length mismatch: expected ${expectedBytes}, got ${rgba.length}.`);
  }

  const meta = computeHazardLetterbox(sourceWidth, sourceHeight);
  const planeSize = HAZARD_INPUT_WIDTH * HAZARD_INPUT_HEIGHT;
  const totalFloats = 3 * planeSize;
  const out =
    reusableBuffer && reusableBuffer.length === totalFloats
      ? reusableBuffer
      : new Float32Array(totalFloats);

  out.fill(HAZARD_PAD_VALUE);

  const bOffset = 0;
  const gOffset = planeSize;
  const rOffset = planeSize * 2;

  for (let dy = 0; dy < meta.resizedHeight; dy++) {
    const sy = Math.min(
      sourceHeight - 1,
      Math.floor(((dy + 0.5) * sourceHeight) / meta.resizedHeight),
    );
    const dstRow = meta.padTop + dy;
    for (let dx = 0; dx < meta.resizedWidth; dx++) {
      const sx = Math.min(
        sourceWidth - 1,
        Math.floor(((dx + 0.5) * sourceWidth) / meta.resizedWidth),
      );
      const srcIdx = (sy * sourceWidth + sx) * 4;
      const dstIdx = dstRow * HAZARD_INPUT_WIDTH + (meta.padLeft + dx);

      // BGR channel order in [0, 255]
      out[bOffset + dstIdx] = rgba[srcIdx + 2] ?? 0;
      out[gOffset + dstIdx] = rgba[srcIdx + 1] ?? 0;
      out[rOffset + dstIdx] = rgba[srcIdx] ?? 0;
    }
  }

  return {
    tensor: out,
    dims: [1, 3, HAZARD_INPUT_WIDTH, HAZARD_INPUT_HEIGHT],
    metadata: meta,
  };
}
