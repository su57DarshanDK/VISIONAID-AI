import { COCO_CLASS_COUNT, getCocoLabel } from './cocoLabels';
import type { BoundingBox, Detection } from './detectionTypes';
import type { LetterboxMetadata } from './preprocess';

export const DEFAULT_STRIDES: readonly number[] = [8, 16, 32] as const;
export const DEFAULT_CONFIDENCE_THRESHOLD = 0.25;
export const DEFAULT_IOU_THRESHOLD = 0.45;
export const DEFAULT_MAX_DETECTIONS = 50;

/**
 * Guard limit for `Math.exp()` inputs so corrupt raw width/height logits do
 * not overflow into `Infinity`.
 */
const MAX_EXP_LOGIT = 20;

export interface GridAnchor {
  readonly gridX: number;
  readonly gridY: number;
  readonly stride: number;
}

export interface PostprocessOptions {
  readonly numClasses?: number;
  readonly strides?: readonly number[];
  readonly confidenceThreshold?: number;
  readonly iouThreshold?: number;
  readonly maxDetections?: number;
}

/**
 * Clamps an already-activated probability into `[0, 1]`, mapping non-finite
 * values to `0`. Does not apply sigmoid.
 */
export function clampProbability(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  if (value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return value;
}

function validatePositiveInt(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer, received ${value}.`);
  }
}

function validateUnitInterval(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${name} must be a finite number in [0, 1], received ${value}.`);
  }
}

function validateStrides(
  inputWidth: number,
  inputHeight: number,
  strides: readonly number[],
): void {
  if (!Array.isArray(strides) || strides.length === 0) {
    throw new RangeError('strides must be a non-empty array of positive integers.');
  }

  for (const stride of strides) {
    validatePositiveInt(stride, 'stride');
    if (inputWidth % stride !== 0 || inputHeight % stride !== 0) {
      throw new RangeError(
        `Stride ${stride} does not evenly divide input dimensions ${inputWidth}x${inputHeight}.`,
      );
    }
  }
}

/**
 * Computes the total number of anchor predictions across all YOLOX feature-map
 * stride levels. For 416x416 with strides [8, 16, 32], this returns 3549.
 */
export function computeExpectedPredictions(
  inputWidth: number,
  inputHeight: number,
  strides: readonly number[] = DEFAULT_STRIDES,
): number {
  validatePositiveInt(inputWidth, 'inputWidth');
  validatePositiveInt(inputHeight, 'inputHeight');
  validateStrides(inputWidth, inputHeight, strides);

  let total = 0;
  for (const stride of strides) {
    total += (inputWidth / stride) * (inputHeight / stride);
  }
  return total;
}

/**
 * Generates anchor grid coordinates in YOLOX row-major flattening order per
 * stride level: for each stride, iterate `gridY` from `0..gridH-1`, then
 * `gridX` from `0..gridW-1`.
 */
export function buildYoloxGrid(
  inputWidth: number,
  inputHeight: number,
  strides: readonly number[] = DEFAULT_STRIDES,
): GridAnchor[] {
  validatePositiveInt(inputWidth, 'inputWidth');
  validatePositiveInt(inputHeight, 'inputHeight');
  validateStrides(inputWidth, inputHeight, strides);

  const anchors: GridAnchor[] = [];
  for (const stride of strides) {
    const gridW = inputWidth / stride;
    const gridH = inputHeight / stride;
    for (let gridY = 0; gridY < gridH; gridY++) {
      for (let gridX = 0; gridX < gridW; gridX++) {
        anchors.push({ gridX, gridY, stride });
      }
    }
  }
  return anchors;
}

/**
 * Computes Intersection over Union (IoU) between two axis-aligned bounding boxes.
 */
export function computeIoU(a: BoundingBox, b: BoundingBox): number {
  const ax2 = a.x + a.width;
  const ay2 = a.y + a.height;
  const bx2 = b.x + b.width;
  const by2 = b.y + b.height;

  const interX1 = Math.max(a.x, b.x);
  const interY1 = Math.max(a.y, b.y);
  const interX2 = Math.min(ax2, bx2);
  const interY2 = Math.min(ay2, by2);

  const interWidth = Math.max(0, interX2 - interX1);
  const interHeight = Math.max(0, interY2 - interY1);
  const interArea = interWidth * interHeight;

  if (interArea <= 0) {
    return 0;
  }

  const areaA = Math.max(0, a.width) * Math.max(0, a.height);
  const areaB = Math.max(0, b.width) * Math.max(0, b.height);
  const unionArea = areaA + areaB - interArea;

  if (unionArea <= 0 || !Number.isFinite(unionArea)) {
    return 0;
  }

  return interArea / unionArea;
}

/**
 * Applies class-aware Non-Maximum Suppression (NMS), returning detections
 * ordered by descending confidence and capped at `maxDetections`.
 */
export function classAwareNms(
  candidates: readonly Detection[],
  iouThreshold: number = DEFAULT_IOU_THRESHOLD,
  maxDetections: number = DEFAULT_MAX_DETECTIONS,
): Detection[] {
  validateUnitInterval(iouThreshold, 'iouThreshold');
  if (!Number.isInteger(maxDetections) || maxDetections < 0) {
    throw new RangeError(
      `maxDetections must be a non-negative integer, received ${maxDetections}.`,
    );
  }

  if (maxDetections === 0 || candidates.length === 0) {
    return [];
  }

  const sorted = [...candidates].sort((a, b) => b.confidence - a.confidence);
  const selected: Detection[] = [];

  for (const candidate of sorted) {
    if (selected.length >= maxDetections) {
      break;
    }

    let suppressed = false;
    for (const kept of selected) {
      if (
        kept.classId === candidate.classId &&
        computeIoU(kept.box, candidate.box) > iouThreshold
      ) {
        suppressed = true;
        break;
      }
    }

    if (!suppressed) {
      selected.push(candidate);
    }
  }

  return selected;
}

function restoreNormalizedBox(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  letterbox: LetterboxMetadata,
): BoundingBox | null {
  const halfW = width / 2;
  const halfH = height / 2;

  const inputX1 = centerX - halfW;
  const inputY1 = centerY - halfH;
  const inputX2 = centerX + halfW;
  const inputY2 = centerY + halfH;

  const srcX1 = (inputX1 - letterbox.padX) / letterbox.scale;
  const srcY1 = (inputY1 - letterbox.padY) / letterbox.scale;
  const srcX2 = (inputX2 - letterbox.padX) / letterbox.scale;
  const srcY2 = (inputY2 - letterbox.padY) / letterbox.scale;

  const normX1 = Math.min(1, Math.max(0, srcX1 / letterbox.sourceWidth));
  const normY1 = Math.min(1, Math.max(0, srcY1 / letterbox.sourceHeight));
  const normX2 = Math.min(1, Math.max(0, srcX2 / letterbox.sourceWidth));
  const normY2 = Math.min(1, Math.max(0, srcY2 / letterbox.sourceHeight));

  const normWidth = normX2 - normX1;
  const normHeight = normY2 - normY1;

  if (
    !Number.isFinite(normX1) ||
    !Number.isFinite(normY1) ||
    !Number.isFinite(normWidth) ||
    !Number.isFinite(normHeight) ||
    normWidth <= 0 ||
    normHeight <= 0
  ) {
    return null;
  }

  return {
    x: normX1,
    y: normY1,
    width: normWidth,
    height: normHeight,
  };
}

/**
 * Decodes a raw YOLOX ONNX output tensor (`[1, 3549, 85]` flattened as a
 * `Float32Array`) into filtered, class-aware-NMS-suppressed detections with
 * normalized `[0, 1]` bounding boxes mapped back to the original image frame.
 */
export function decodeYoloxOutput(
  output: Float32Array,
  letterbox: LetterboxMetadata,
  options: PostprocessOptions = {},
): Detection[] {
  if (!(output instanceof Float32Array)) {
    throw new TypeError('Model output must be a Float32Array.');
  }

  const numClasses = options.numClasses ?? COCO_CLASS_COUNT;
  const strides = options.strides ?? DEFAULT_STRIDES;
  const confidenceThreshold = options.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD;
  const iouThreshold = options.iouThreshold ?? DEFAULT_IOU_THRESHOLD;
  const maxDetections = options.maxDetections ?? DEFAULT_MAX_DETECTIONS;

  if (numClasses !== COCO_CLASS_COUNT) {
    throw new RangeError(
      `Expected numClasses=${COCO_CLASS_COUNT} for COCO-80 mapping, received ${numClasses}.`,
    );
  }
  validateUnitInterval(confidenceThreshold, 'confidenceThreshold');
  validateUnitInterval(iouThreshold, 'iouThreshold');
  if (!Number.isInteger(maxDetections) || maxDetections < 0) {
    throw new RangeError(
      `maxDetections must be a non-negative integer, received ${maxDetections}.`,
    );
  }

  if (
    !Number.isFinite(letterbox.scale) ||
    letterbox.scale <= 0 ||
    !Number.isFinite(letterbox.sourceWidth) ||
    letterbox.sourceWidth <= 0 ||
    !Number.isFinite(letterbox.sourceHeight) ||
    letterbox.sourceHeight <= 0
  ) {
    throw new RangeError('Invalid letterbox metadata for coordinate restoration.');
  }

  const anchors = buildYoloxGrid(letterbox.inputWidth, letterbox.inputHeight, strides);
  const rowWidth = 5 + numClasses;
  const expectedLength = anchors.length * rowWidth;

  if (output.length !== expectedLength) {
    throw new RangeError(
      `Output length mismatch: expected ${expectedLength} (${anchors.length} x ${rowWidth}), received ${output.length}.`,
    );
  }

  const candidates: Detection[] = [];

  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    if (!anchor) continue;

    const base = i * rowWidth;
    const rawX = output[base];
    const rawY = output[base + 1];
    const rawW = output[base + 2];
    const rawH = output[base + 3];
    const rawObj = output[base + 4];

    if (
      rawX === undefined ||
      rawY === undefined ||
      rawW === undefined ||
      rawH === undefined ||
      rawObj === undefined ||
      !Number.isFinite(rawX) ||
      !Number.isFinite(rawY) ||
      !Number.isFinite(rawW) ||
      !Number.isFinite(rawH) ||
      !Number.isFinite(rawObj)
    ) {
      continue;
    }

    const objectness = clampProbability(rawObj);
    if (objectness <= 0 || objectness < confidenceThreshold) {
      continue;
    }

    let bestClassId = -1;
    let bestClassProb = 0;

    for (let c = 0; c < numClasses; c++) {
      const rawClassProb = output[base + 5 + c];
      if (rawClassProb === undefined || !Number.isFinite(rawClassProb)) {
        continue;
      }
      const prob = clampProbability(rawClassProb);
      if (prob > bestClassProb) {
        bestClassProb = prob;
        bestClassId = c;
      }
    }

    if (bestClassId < 0) {
      continue;
    }

    const confidence = objectness * bestClassProb;
    if (confidence < confidenceThreshold) {
      continue;
    }

    if (Math.abs(rawW) > MAX_EXP_LOGIT || Math.abs(rawH) > MAX_EXP_LOGIT) {
      continue;
    }

    const centerX = (rawX + anchor.gridX) * anchor.stride;
    const centerY = (rawY + anchor.gridY) * anchor.stride;
    const boxWidth = Math.exp(rawW) * anchor.stride;
    const boxHeight = Math.exp(rawH) * anchor.stride;

    if (
      !Number.isFinite(centerX) ||
      !Number.isFinite(centerY) ||
      !Number.isFinite(boxWidth) ||
      !Number.isFinite(boxHeight) ||
      boxWidth <= 0 ||
      boxHeight <= 0
    ) {
      continue;
    }

    const box = restoreNormalizedBox(centerX, centerY, boxWidth, boxHeight, letterbox);
    if (!box) {
      continue;
    }

    const label = getCocoLabel(bestClassId);
    if (!label) {
      continue;
    }

    candidates.push({
      id: `det-${bestClassId}-${i}`,
      classId: bestClassId,
      label,
      confidence,
      box,
    });
  }

  return classAwareNms(candidates, iouThreshold, maxDetections);
}
