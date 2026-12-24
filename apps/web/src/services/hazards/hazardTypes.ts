import type { BoundingBox, DetectionEngineState } from '../detection/detectionTypes';
import type { DepthQualityStatus } from '../spatial/spatialTypes';

/**
 * Locked six-class Indian road-hazard taxonomy IDs matching Phase 5.1–5.6.
 * Strictly separate from COCO-80 class IDs (0–79).
 */
export type HazardClassId = 0 | 1 | 2 | 3 | 4 | 5;

export type HazardLabel =
  | 'POTHOLE'
  | 'OPEN_DRAIN'
  | 'UNCOVERED_MANHOLE'
  | 'BROKEN_FOOTPATH'
  | 'ROAD_DEBRIS'
  | 'CONSTRUCTION_OBSTACLE';

export const HAZARD_CLASS_ORDER: readonly HazardLabel[] = [
  'POTHOLE',
  'OPEN_DRAIN',
  'UNCOVERED_MANHOLE',
  'BROKEN_FOOTPATH',
  'ROAD_DEBRIS',
  'CONSTRUCTION_OBSTACLE',
] as const;

export const HAZARD_CLASS_COUNT = 6 as const;

export type HazardModelValidationStatus = 'NOT_TRAINED_TEMPLATE' | 'UNVALIDATED' | 'VALIDATED';

export type HazardAvailabilityStatus =
  | 'MODEL_UNAVAILABLE'
  | 'MODEL_NOT_TRAINED'
  | 'MODEL_UNVALIDATED'
  | 'READY'
  | 'RUNNING'
  | 'PAUSED'
  | 'ERROR';

export type HazardDetectionValidity = 'VALID' | 'LOW_CONFIDENCE_CANDIDATE' | 'STALE';

export type HazardRiskLevel = 'UNKNOWN' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface HazardThresholdConfig {
  readonly confidenceThreshold: number;
  readonly minConsecutiveFrames: number;
  readonly minNormalizedArea: number;
  readonly iouThreshold: number;
  readonly maxDetections: number;
}

export interface HazardModelManifest {
  readonly schemaVersion: string;
  readonly id: string;
  readonly name: string;
  readonly architecture: 'YOLOX-Tiny';
  readonly version: string;
  readonly validationStatus: HazardModelValidationStatus;
  readonly license: string;
  readonly modelUrl: string;
  readonly sha256: string | null;
  readonly trainingProvenance: {
    readonly trained: boolean;
    readonly datasetManifestPath?: string;
    readonly notes?: string;
  };
  readonly runtime: string;
  readonly input: {
    readonly name: string;
    readonly shape: readonly [1, 3, 416, 416];
    readonly dtype: 'float32';
    readonly colorOrder: 'BGR';
    readonly valueRange: readonly [0, 255];
    readonly letterboxPadValue: 114;
  };
  readonly output: {
    readonly name: string;
    readonly shape: readonly [1, 3549, 11];
    readonly dtype: 'float32';
    readonly strides: readonly [8, 16, 32];
    readonly classes: 6;
    readonly classOrder: readonly HazardLabel[];
  };
  readonly thresholds: {
    readonly confidenceThreshold: number;
    readonly iouThreshold: number;
    readonly maxDetections: number;
  };
}

export interface HazardDetection {
  readonly id: string;
  readonly classId: HazardClassId;
  readonly label: HazardLabel;
  readonly confidence: number;
  readonly consecutiveHits: number;
  readonly isTemporallyConfirmed: boolean;
  readonly box: BoundingBox;
  readonly frameId: number;
  readonly timestampMs: number;
  readonly modelVersion: string;
  readonly validity: HazardDetectionValidity;
  readonly relativeDepthMedian: number | null;
  readonly depthQualityStatus: DepthQualityStatus;
  readonly depthConfidence: number;
  readonly calibratedDistanceMeters: number | null;
  readonly isMetricCalibrated: boolean;
}

export interface HazardDetectionResult {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly hazards: readonly HazardDetection[];
  readonly inferenceTimeMs: number;
  readonly totalTimeMs: number;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly validationStatus: HazardModelValidationStatus;
}

export interface HazardModelConfiguration {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly modelUrl: string;
  readonly inputWidth: 416;
  readonly inputHeight: 416;
  readonly inputName: string;
  readonly outputName: string;
  readonly colorOrder: 'BGR';
  readonly valueRange: readonly [0, 255];
  readonly letterboxPadValue: 114;
  readonly strides: readonly [8, 16, 32];
  readonly numClasses: 6;
  readonly confidenceThreshold: number;
  readonly iouThreshold: number;
  readonly maxDetections: number;
  readonly executionProviders: readonly ['wasm'];
}

export interface HazardRiskAssessment {
  readonly detectionId: string;
  readonly label: HazardLabel;
  readonly riskLevel: HazardRiskLevel;
  readonly score: number | null;
  readonly reasons: readonly string[];
  readonly isActionableForVoice: boolean;
}

export interface HazardEngineStatus {
  readonly state: DetectionEngineState;
  readonly availability: HazardAvailabilityStatus;
  readonly validationStatus: HazardModelValidationStatus;
  readonly lastError: string | null;
  readonly framesProcessed: number;
  readonly framesDropped: number;
  readonly staleResultsDropped: number;
  readonly lastInferenceMs: number;
  readonly fps: number;
}
