import type { BoundingBox, DetectionEngineState } from '../detection/detectionTypes';
import type { DepthQualityStatus } from '../spatial/spatialTypes';

/**
 * Locked six-class Indian road-hazard taxonomy IDs matching Phase 5.1–5.3.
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

export interface HazardThresholdConfig {
  readonly confidenceThreshold: number;
  readonly minConsecutiveFrames: number;
  readonly minNormalizedArea: number;
}

export interface HazardDetection {
  readonly id: string;
  readonly classId: HazardClassId;
  readonly label: HazardLabel;
  readonly confidence: number;
  readonly consecutiveHits: number;
  readonly isTemporallyConfirmed: boolean;
  readonly box: BoundingBox;
  readonly relativeDepthMedian: number | null;
  readonly depthQualityStatus: DepthQualityStatus;
  readonly calibratedDistanceMeters: number | null;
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
}

export interface HazardModelConfiguration {
  readonly modelId: string;
  readonly modelUrl: string;
  readonly inputWidth: 416;
  readonly inputHeight: 416;
  readonly colorOrder: 'BGR';
  readonly valueRange: readonly [0, 255];
  readonly letterboxPadValue: 114;
  readonly strides: readonly [8, 16, 32];
  readonly numClasses: 6;
  readonly executionProviders: readonly ['wasm'];
}

export interface HazardEngineStatus {
  readonly state: DetectionEngineState;
  readonly lastError: string | null;
  readonly framesProcessed: number;
  readonly framesDropped: number;
  readonly staleResultsDropped: number;
  readonly lastInferenceMs: number;
  readonly fps: number;
}
