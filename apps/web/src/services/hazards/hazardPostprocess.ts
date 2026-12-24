import type { BoundingBox } from '../detection/detectionTypes';
import type { HazardLetterboxMetadata } from './hazardPreprocess';
import {
  HAZARD_CLASS_COUNT,
  HAZARD_CLASS_ORDER,
  type HazardClassId,
  type HazardLabel,
} from './hazardTypes';

export const HAZARD_STRIDES: readonly [8, 16, 32] = [8, 16, 32];
export const HAZARD_PREDICTION_ROWS = 3549 as const;
export const HAZARD_ROW_WIDTH = 4 + 1 + HAZARD_CLASS_COUNT; // 11

export interface DecodedHazardCandidate {
  readonly classId: HazardClassId;
  readonly label: HazardLabel;
  readonly confidence: number;
  readonly box: BoundingBox;
}

export interface HazardPostprocessOptions {
  readonly confidenceThreshold: number;
  readonly iouThreshold: number;
  readonly maxDetections: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function computeHazardBoxIoU(a: BoundingBox, b: BoundingBox): number {
  const ax2 = a.x + a.width;
  const ay2 = a.y + a.height;
  const bx2 = b.x + b.width;
  const by2 = b.y + b.height;

  const ix1 = Math.max(a.x, b.x);
  const iy1 = Math.max(a.y, b.y);
  const ix2 = Math.min(ax2, bx2);
  const iy2 = Math.min(ay2, by2);

  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;

  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Decodes `[1, 3549, 11]` six-class YOLOX-Tiny output tensors into clipped,
 * normalized `[0, 1]` bounding boxes in original camera-frame coordinates.
 */
export function decodeHazardYoloxOutput(
  output: Float32Array,
  letterbox: HazardLetterboxMetadata,
  options: HazardPostprocessOptions,
): readonly DecodedHazardCandidate[] {
  const expectedLength = HAZARD_PREDICTION_ROWS * HAZARD_ROW_WIDTH;
  if (output.length !== expectedLength) {
    throw new Error(
      `Invalid hazard output tensor length: expected ${expectedLength} (3549x11), got ${output.length}.`,
    );
  }

  const candidates: DecodedHazardCandidate[] = [];
  let rowIndex = 0;

  for (const stride of HAZARD_STRIDES) {
    const gridW = Math.floor(letterbox.inputWidth / stride);
    const gridH = Math.floor(letterbox.inputHeight / stride);

    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        const base = rowIndex * HAZARD_ROW_WIDTH;
        rowIndex += 1;

        const rawX = output[base] ?? NaN;
        const rawY = output[base + 1] ?? NaN;
        const rawW = output[base + 2] ?? NaN;
        const rawH = output[base + 3] ?? NaN;
        const rawObj = output[base + 4] ?? NaN;

        if (
          !Number.isFinite(rawX) ||
          !Number.isFinite(rawY) ||
          !Number.isFinite(rawW) ||
          !Number.isFinite(rawH) ||
          !Number.isFinite(rawObj)
        ) {
          continue;
        }

        const objectness = clamp01(rawObj);
        if (objectness < options.confidenceThreshold) {
          continue;
        }

        let bestClass = -1;
        let bestProb = 0;
        for (let c = 0; c < HAZARD_CLASS_COUNT; c++) {
          const p = clamp01(output[base + 5 + c] ?? 0);
          if (p > bestProb) {
            bestProb = p;
            bestClass = c;
          }
        }

        const confidence = objectness * bestProb;
        if (bestClass < 0 || confidence < options.confidenceThreshold) {
          continue;
        }

        const cxInput = (rawX + gx) * stride;
        const cyInput = (rawY + gy) * stride;
        const wInput = Math.exp(Math.min(20, rawW)) * stride;
        const hInput = Math.exp(Math.min(20, rawH)) * stride;

        if (!Number.isFinite(wInput) || !Number.isFinite(hInput) || wInput <= 0 || hInput <= 0) {
          continue;
        }

        // Convert from 416x416 letterboxed coordinates back to original frame [0, 1]
        const x1Orig = (cxInput - wInput / 2 - letterbox.padLeft) / letterbox.scale;
        const y1Orig = (cyInput - hInput / 2 - letterbox.padTop) / letterbox.scale;
        const x2Orig = (cxInput + wInput / 2 - letterbox.padLeft) / letterbox.scale;
        const y2Orig = (cyInput + hInput / 2 - letterbox.padTop) / letterbox.scale;

        const normX1 = clamp01(x1Orig / letterbox.originalWidth);
        const normY1 = clamp01(y1Orig / letterbox.originalHeight);
        const normX2 = clamp01(x2Orig / letterbox.originalWidth);
        const normY2 = clamp01(y2Orig / letterbox.originalHeight);

        const normW = normX2 - normX1;
        const normH = normY2 - normY1;
        if (normW <= 0 || normH <= 0) {
          continue;
        }

        const classId = bestClass as HazardClassId;
        const label = HAZARD_CLASS_ORDER[classId];
        if (!label) {
          continue;
        }
        candidates.push({
          classId,
          label,
          confidence,
          box: {
            x: normX1,
            y: normY1,
            width: normW,
            height: normH,
          },
        });
      }
    }
  }

  candidates.sort((a, b) => b.confidence - a.confidence);

  // Class-aware NMS
  const kept: DecodedHazardCandidate[] = [];
  for (const cand of candidates) {
    let suppressed = false;
    for (const prev of kept) {
      if (
        prev.classId === cand.classId &&
        computeHazardBoxIoU(prev.box, cand.box) > options.iouThreshold
      ) {
        suppressed = true;
        break;
      }
    }
    if (!suppressed) {
      kept.push(cand);
      if (kept.length >= options.maxDetections) {
        break;
      }
    }
  }

  return kept;
}
