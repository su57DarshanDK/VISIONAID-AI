import type { DepthValueKind } from '../depth/depthTypes';
import type { DepthQualityStatus } from '../spatial/spatialTypes';

export const CALIBRATION_SCHEMA_VERSION = '1.0.0' as const;

export const SUGGESTED_CALIBRATION_DISTANCES_M: readonly number[] = [
  0.5, 0.75, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0,
] as const;

export type CalibrationSampleSplit = 'calibration' | 'validation';

export type CalibrationModelKind = 'inverse-linear' | 'monotonic-piecewise';

export type CalibrationProfileStatus =
  'UNVALIDATED' | 'PRELIMINARY' | 'VALIDATED' | 'RECALIBRATION_REQUIRED' | 'INVALID';

export type DistanceRejectionReason =
  | 'MISSING_PROFILE'
  | 'INVALID_PROFILE'
  | 'UNVALIDATED_PROFILE'
  | 'CAMERA_MISMATCH'
  | 'MODEL_MISMATCH'
  | 'STALE_DEPTH'
  | 'TIMESTAMP_MISMATCH'
  | 'INVALID_RELATIVE_DEPTH'
  | 'LOW_SPATIAL_QUALITY'
  | 'INSUFFICIENT_SAMPLES'
  | 'OUT_OF_RANGE_EXTRAPOLATION'
  | 'NON_FINITE_PREDICTION';

/**
 * Explicit camera & preprocessing configuration attached to samples and profiles.
 * Does NOT rely on user-agent sniffing as proof of a specific physical camera.
 */
export interface CameraConfiguration {
  readonly deviceLabel: string | null;
  readonly facingMode: 'environment' | 'user';
  readonly videoWidth: number;
  readonly videoHeight: number;
  readonly zoomLevel: number | null;
  readonly depthModelId: string;
  readonly preprocessingVersion: string;
}

export interface CalibrationSampleRoiSummary {
  readonly boxX: number;
  readonly boxY: number;
  readonly boxWidth: number;
  readonly boxHeight: number;
  readonly validPixelCount: number;
  readonly totalRoiPixels: number;
}

/**
 * Single manually measured ground-truth association sample.
 * Raw camera images are intentionally NOT stored in calibration samples.
 */
export interface CalibrationSample {
  readonly id: string;
  readonly split: CalibrationSampleSplit;
  readonly label: string;
  readonly classId: number;
  readonly relativeDepthMedian: number;
  readonly relativeDepthIqr: number;
  readonly depthKind: DepthValueKind;
  readonly roi: CalibrationSampleRoiSummary;
  readonly groundTruthDistanceMeters: number;
  readonly sourceFrameTimestampMs: number;
  readonly depthTimestampMs: number;
  readonly cameraConfig: CameraConfiguration;
  readonly validPixelRatio: number;
  readonly detectionConfidence: number;
  readonly collectedAtIso: string;
  readonly verifiedByResearcher: boolean;
  readonly accepted: boolean;
  readonly rejectionNote?: string;
}

export interface InverseLinearParameters {
  readonly kind: 'inverse-linear';
  /** Equation: `1 / d = slope * relativeDepth + intercept` */
  readonly slope: number;
  readonly intercept: number;
}

export interface MonotonicAnchorPoint {
  readonly relativeDepth: number;
  readonly distanceMeters: number;
}

export interface MonotonicPiecewiseParameters {
  readonly kind: 'monotonic-piecewise';
  /**
   * Sorted ascending by `relativeDepth`, strictly non-increasing in
   * `distanceMeters` (for relative-inverse depth where higher = closer).
   */
  readonly anchors: readonly MonotonicAnchorPoint[];
}

export type CalibrationModelParameters = InverseLinearParameters | MonotonicPiecewiseParameters;

export interface DistanceRangeMeters {
  readonly minMeters: number;
  readonly maxMeters: number;
}

export interface RelativeDepthDomain {
  readonly minRelativeDepth: number;
  readonly maxRelativeDepth: number;
}

export interface CalibrationFitResult {
  readonly ok: boolean;
  readonly modelKind: CalibrationModelKind;
  readonly calibrationModelVersion: string;
  readonly parameters: CalibrationModelParameters | null;
  readonly validatedDistanceRange: DistanceRangeMeters | null;
  readonly relativeDepthDomain: RelativeDepthDomain | null;
  readonly sampleCountUsed: number;
  readonly trainRmseMeters: number | null;
  readonly reason: string | null;
}

export interface DistanceBandMetrics {
  readonly bandLabel: string;
  readonly minMeters: number;
  readonly maxMeters: number;
  readonly count: number;
  readonly maeMeters: number;
  readonly rmseMeters: number;
  readonly biasMeters: number;
}

export interface CalibrationValidationMetrics {
  readonly isPreliminary: boolean;
  readonly acceptedCount: number;
  readonly rejectedCount: number;
  readonly maeMeters: number | null;
  readonly rmseMeters: number | null;
  readonly mapePercent: number | null;
  readonly medianAbsoluteErrorMeters: number | null;
  readonly biasMeters: number | null;
  readonly bandMetrics: readonly DistanceBandMetrics[];
  readonly evaluatedAtIso: string;
  readonly leakageCheckPassed: boolean;
  readonly notes: readonly string[];
}

export interface CalibrationDatasetMetadata {
  readonly calibrationSampleCount: number;
  readonly validationSampleCount: number;
  readonly distinctDistanceLevels: number;
  readonly calibrationSampleIds: readonly string[];
  readonly validationSampleIds: readonly string[];
}

export interface CalibrationProfile {
  readonly schemaVersion: typeof CALIBRATION_SCHEMA_VERSION;
  readonly profileId: string;
  readonly name: string;
  readonly status: CalibrationProfileStatus;
  readonly cameraConfig: CameraConfiguration;
  readonly calibrationModelVersion: string;
  readonly parameters: CalibrationModelParameters | null;
  readonly validatedDistanceRange: DistanceRangeMeters | null;
  readonly relativeDepthDomain: RelativeDepthDomain | null;
  readonly datasetMetadata: CalibrationDatasetMetadata;
  readonly validationMetrics: CalibrationValidationMetrics | null;
  readonly createdAtIso: string;
  readonly calibratedAtIso: string | null;
  readonly notes: readonly string[];
}

export interface ProfileCompatibilityResult {
  readonly compatible: boolean;
  readonly status: CalibrationProfileStatus;
  readonly reasons: readonly DistanceRejectionReason[];
  readonly details: readonly string[];
}

export interface MetricDistanceEstimate {
  readonly detectionId: string;
  readonly label: string;
  readonly estimatedDistanceMeters: number | null;
  readonly uncertaintyIntervalMeters: readonly [number, number] | null;
  readonly calibrationStatus: CalibrationProfileStatus;
  readonly depthQualityStatus: DepthQualityStatus;
  readonly measurementTimestampMs: number;
  readonly validatedRangeMeters: DistanceRangeMeters | null;
  readonly rejectionReasons: readonly DistanceRejectionReason[];
  readonly detail: string | null;
}
