import type { BoundingBox } from '../detection/detectionTypes';
import type { DepthMap } from '../depth/depthTypes';
import type { DepthRegionSample, DepthRoiRect } from './spatialTypes';

export const DEFAULT_INNER_CROP_FRACTION = 0.6;
export const DEFAULT_MAX_SAMPLES_PER_OBJECT = 1024;

/**
 * Computes a linearly interpolated quantile (`q` in `[0, 1]`) from a non-empty
 * pre-sorted ascending array of finite numbers.
 */
export function computeQuantile(sortedValues: readonly number[], q: number): number | null {
  if (sortedValues.length === 0 || !Number.isFinite(q)) {
    return null;
  }
  const clampedQ = Math.min(1, Math.max(0, q));
  const pos = (sortedValues.length - 1) * clampedQ;
  const lowerIdx = Math.floor(pos);
  const upperIdx = Math.ceil(pos);
  const lowerVal = sortedValues[lowerIdx];
  const upperVal = sortedValues[upperIdx];

  if (lowerVal === undefined || upperVal === undefined) {
    return null;
  }
  if (lowerIdx === upperIdx) {
    return lowerVal;
  }
  const weight = pos - lowerIdx;
  return lowerVal + (upperVal - lowerVal) * weight;
}

/**
 * Maps a normalized `[0, 1]` YOLOX detection bounding box (in original raw
 * video frame space) into integer `[x1, x2) × [y1, y2)` ROI bounds inside a
 * `DepthMap`, reversing any aspect-ratio differences and clipping strictly to
 * the unpadded image region of the depth map's letterbox transform.
 *
 * Applies an inner crop (`innerCropFraction`) to reduce background bleed.
 * Note: CSS `object-cover` and preview mirroring are display-only transforms;
 * both YOLOX and Depth Anything operate on the raw unmirrored video frame.
 */
export function mapNormalizedBoxToDepthRoi(
  box: BoundingBox,
  depthMap: DepthMap,
  innerCropFraction: number = DEFAULT_INNER_CROP_FRACTION,
): DepthRoiRect | null {
  const { transform, width: dmWidth, height: dmHeight } = depthMap;

  if (
    dmWidth <= 0 ||
    dmHeight <= 0 ||
    !Number.isFinite(box.x) ||
    !Number.isFinite(box.y) ||
    !Number.isFinite(box.width) ||
    !Number.isFinite(box.height) ||
    box.width <= 0 ||
    box.height <= 0 ||
    !Number.isFinite(transform.sourceWidth) ||
    transform.sourceWidth <= 0 ||
    !Number.isFinite(transform.sourceHeight) ||
    transform.sourceHeight <= 0 ||
    !Number.isFinite(transform.inputWidth) ||
    transform.inputWidth <= 0 ||
    !Number.isFinite(transform.inputHeight) ||
    transform.inputHeight <= 0 ||
    !Number.isFinite(transform.scale) ||
    transform.scale <= 0
  ) {
    return null;
  }

  // Clamp normalized detection box to valid source frame [0, 1]
  const bx1 = Math.max(0, Math.min(1, box.x));
  const by1 = Math.max(0, Math.min(1, box.y));
  const bx2 = Math.max(0, Math.min(1, box.x + box.width));
  const by2 = Math.max(0, Math.min(1, box.y + box.height));
  if (bx2 <= bx1 || by2 <= by1) {
    return null;
  }

  // Source pixels -> depth-model letterboxed input coordinates -> depth-map output pixels
  const outScaleX = dmWidth / transform.inputWidth;
  const outScaleY = dmHeight / transform.inputHeight;

  const fullX1 = (bx1 * transform.sourceWidth * transform.scale + transform.padX) * outScaleX;
  const fullY1 = (by1 * transform.sourceHeight * transform.scale + transform.padY) * outScaleY;
  const fullX2 = (bx2 * transform.sourceWidth * transform.scale + transform.padX) * outScaleX;
  const fullY2 = (by2 * transform.sourceHeight * transform.scale + transform.padY) * outScaleY;

  // Valid unpadded region inside depth map so letterbox padding never leaks in
  const validMinX = transform.padX * outScaleX;
  const validMinY = transform.padY * outScaleY;
  const validMaxX = (transform.padX + transform.resizedWidth) * outScaleX;
  const validMaxY = (transform.padY + transform.resizedHeight) * outScaleY;

  const clippedX1 = Math.max(validMinX, Math.min(validMaxX, fullX1));
  const clippedY1 = Math.max(validMinY, Math.min(validMaxY, fullY1));
  const clippedX2 = Math.max(validMinX, Math.min(validMaxX, fullX2));
  const clippedY2 = Math.max(validMinY, Math.min(validMaxY, fullY2));

  const clippedW = clippedX2 - clippedX1;
  const clippedH = clippedY2 - clippedY1;
  if (clippedW <= 0 || clippedH <= 0) {
    return null;
  }

  const cropFrac = Math.min(1, Math.max(0.1, innerCropFraction));
  const marginX = (clippedW * (1 - cropFrac)) / 2;
  const marginY = (clippedH * (1 - cropFrac)) / 2;

  const innerX1 = clippedX1 + marginX;
  const innerY1 = clippedY1 + marginY;
  const innerX2 = clippedX2 - marginX;
  const innerY2 = clippedY2 - marginY;

  let x1 = Math.floor(innerX1);
  let y1 = Math.floor(innerY1);
  let x2 = Math.ceil(innerX2);
  let y2 = Math.ceil(innerY2);

  // Small-object fallback: ensure at least a 1x1 pixel around the visible center
  if (x2 <= x1) {
    const cx = Math.floor((clippedX1 + clippedX2) / 2);
    x1 = cx;
    x2 = cx + 1;
  }
  if (y2 <= y1) {
    const cy = Math.floor((clippedY1 + clippedY2) / 2);
    y1 = cy;
    y2 = cy + 1;
  }

  const minBoundX = Math.max(0, Math.floor(validMinX));
  const minBoundY = Math.max(0, Math.floor(validMinY));
  const maxBoundX = Math.min(dmWidth, Math.ceil(validMaxX));
  const maxBoundY = Math.min(dmHeight, Math.ceil(validMaxY));

  x1 = Math.max(minBoundX, Math.min(maxBoundX - 1, x1));
  y1 = Math.max(minBoundY, Math.min(maxBoundY - 1, y1));
  x2 = Math.max(x1 + 1, Math.min(maxBoundX, x2));
  y2 = Math.max(y1 + 1, Math.min(maxBoundY, y2));

  if (x2 <= x1 || y2 <= y1 || x2 > dmWidth || y2 > dmHeight) {
    return null;
  }

  return { x1, y1, x2, y2 };
}

/**
 * Samples valid finite relative-depth pixels inside `roi` using deterministic
 * stride subsampling when the ROI is large, returning robust median and IQR
 * statistics. Never invents values when no valid pixels exist.
 */
export function sampleDepthRegion(
  depthMap: DepthMap,
  roi: DepthRoiRect | null,
  maxSamples: number = DEFAULT_MAX_SAMPLES_PER_OBJECT,
): DepthRegionSample {
  if (!roi) {
    return {
      validPixelCount: 0,
      totalRoiPixels: 0,
      validPixelRatio: 0,
      median: null,
      p25: null,
      p75: null,
      iqr: null,
    };
  }

  const roiW = roi.x2 - roi.x1;
  const roiH = roi.y2 - roi.y1;
  if (roiW <= 0 || roiH <= 0) {
    return {
      validPixelCount: 0,
      totalRoiPixels: 0,
      validPixelRatio: 0,
      median: null,
      p25: null,
      p75: null,
      iqr: null,
    };
  }

  const safeMax = Math.max(16, Math.floor(maxSamples));
  const fullArea = roiW * roiH;
  const stride = fullArea > safeMax ? Math.ceil(Math.sqrt(fullArea / safeMax)) : 1;

  const validSamples: number[] = [];
  let sampledTotal = 0;

  for (let y = roi.y1; y < roi.y2; y += stride) {
    const rowOffset = y * depthMap.width;
    for (let x = roi.x1; x < roi.x2; x += stride) {
      sampledTotal += 1;
      const idx = rowOffset + x;
      if (depthMap.validMask[idx] === 1) {
        const value = depthMap.values[idx];
        if (value !== undefined && Number.isFinite(value)) {
          validSamples.push(value);
        }
      }
    }
  }

  const validPixelCount = validSamples.length;
  const validPixelRatio = sampledTotal > 0 ? validPixelCount / sampledTotal : 0;

  if (validPixelCount === 0) {
    return {
      validPixelCount: 0,
      totalRoiPixels: sampledTotal,
      validPixelRatio: 0,
      median: null,
      p25: null,
      p75: null,
      iqr: null,
    };
  }

  validSamples.sort((a, b) => a - b);
  const p25 = computeQuantile(validSamples, 0.25);
  const median = computeQuantile(validSamples, 0.5);
  const p75 = computeQuantile(validSamples, 0.75);
  const iqr = p25 !== null && p75 !== null ? Math.max(0, p75 - p25) : null;

  return {
    validPixelCount,
    totalRoiPixels: sampledTotal,
    validPixelRatio,
    median,
    p25,
    p75,
    iqr,
  };
}
