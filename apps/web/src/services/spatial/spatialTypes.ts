import type { BoundingBox } from '../detection/detectionTypes';
import type { DepthValueKind } from '../depth/depthTypes';

export type DepthQualityStatus =
  'GOOD' | 'LOW_CONFIDENCE' | 'STALE' | 'INSUFFICIENT_SAMPLES' | 'UNAVAILABLE';

/**
 * Integer pixel bounds (`[x1, x2) × [y1, y2)`) inside a `DepthMap`.
 */
export interface DepthRoiRect {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface DepthRegionSample {
  readonly validPixelCount: number;
  readonly totalRoiPixels: number;
  readonly validPixelRatio: number;
  readonly median: number | null;
  readonly p25: number | null;
  readonly p75: number | null;
  readonly iqr: number | null;
}

export interface SpatialConfidenceEvaluation {
  readonly status: DepthQualityStatus;
  readonly depthConfidence: number;
  readonly iqrRatio: number;
  readonly isStale: boolean;
  readonly isTimestampMismatched: boolean;
  readonly reasons: readonly string[];
}

export interface SpatialAssociationConfig {
  /**
   * Fraction of width and height retained around the bounding-box center
   * (e.g. `0.6` trims 20% from each edge to reduce background bleed).
   */
  readonly innerCropFraction: number;
  readonly minValidPixelCount: number;
  readonly minValidPixelRatio: number;
  /**
   * Maximum tolerable IQR relative to the frame's total depth dynamic range.
   */
  readonly maxIqrRatio: number;
  readonly maxDepthStalenessMs: number;
  readonly maxTimestampDeltaMs: number;
  readonly minDetectionConfidence: number;
  readonly maxSamplesPerObject: number;
}

/**
 * Immutable object-level spatial association result combining a YOLOX
 * detection with robust relative-depth sampling.
 *
 * IMPORTANT:
 * - `relativeDepthMedian` is affine-invariant relative inverse depth ONLY — NOT meters.
 * - `depthConfidence` describes sampling/temporal quality ONLY — NOT physical distance accuracy.
 * - `detectionConfidence` is kept strictly separate from `depthConfidence`.
 */
export interface ObjectSpatialEstimate {
  readonly detectionId: string;
  readonly classId: number;
  readonly label: string;
  readonly detectionConfidence: number;
  readonly box: BoundingBox;
  readonly depthKind: DepthValueKind;
  readonly relativeDepthMedian: number | null;
  readonly relativeDepthP25: number | null;
  readonly relativeDepthP75: number | null;
  readonly relativeDepthIqr: number | null;
  readonly validPixelCount: number;
  readonly totalRoiPixels: number;
  readonly validPixelRatio: number;
  readonly detectionTimestampMs: number;
  readonly depthTimestampMs: number;
  readonly freshnessMs: number;
  readonly timestampDeltaMs: number;
  readonly qualityStatus: DepthQualityStatus;
  readonly depthConfidence: number;
  readonly reasons: readonly string[];
}

export interface SpatialResult {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly detectionTimestampMs: number;
  readonly depthTimestampMs: number;
  readonly depthModelId: string;
  readonly depthKind: DepthValueKind;
  readonly isStale: boolean;
  readonly estimates: readonly ObjectSpatialEstimate[];
}
