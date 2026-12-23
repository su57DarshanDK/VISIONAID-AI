/**
 * Depth representation tag preventing relative inverse-depth outputs from ever
 * being confused with calibrated physical meters.
 */
export type DepthValueKind = 'relative-inverse';

export type DepthEngineState = 'IDLE' | 'LOADING_MODEL' | 'READY' | 'RUNNING' | 'PAUSED' | 'ERROR';

export interface DepthTransformMetadata {
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly inputWidth: number;
  readonly inputHeight: number;
  readonly scale: number;
  readonly resizedWidth: number;
  readonly resizedHeight: number;
  readonly padX: number;
  readonly padY: number;
}

export interface DepthMap {
  readonly frameId: number;
  readonly timestampMs: number;
  readonly width: number;
  readonly height: number;
  readonly kind: DepthValueKind;
  readonly values: Float32Array;
  readonly validMask: Uint8Array;
  readonly validPixelCount: number;
  readonly minValue: number;
  readonly maxValue: number;
  readonly modelId: string;
  readonly inferenceTimeMs: number;
  readonly transform: DepthTransformMetadata;
}

export interface DepthConfidenceReport {
  readonly score: number;
  readonly validPixelRatio: number;
  readonly normalizedSpread: number;
  readonly stalenessMs: number;
  readonly isStale: boolean;
  readonly isLowConfidence: boolean;
  readonly reasons: readonly string[];
}

export interface DepthMetrics {
  readonly framesProcessed: number;
  readonly framesDropped: number;
  readonly staleResultsDropped: number;
  readonly fps: number;
  readonly lastInferenceMs: number;
  readonly averageInferenceMs: number;
}

export interface DepthModelConfiguration {
  readonly modelId: string;
  readonly modelUrl: string;
  readonly inputWidth: number;
  readonly inputHeight: number;
  readonly multipleOf: number;
  readonly inputName: string;
  readonly outputName: string;
  readonly imageMean: readonly [number, number, number];
  readonly imageStd: readonly [number, number, number];
  readonly padValueRgb: readonly [number, number, number];
  readonly kind: DepthValueKind;
  readonly executionProviders: readonly 'wasm'[];
}
