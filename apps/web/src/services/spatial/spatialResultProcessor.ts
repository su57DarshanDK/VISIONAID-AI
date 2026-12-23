import type { DetectionResult } from '../detection/detectionTypes';
import type { DepthMap } from '../depth/depthTypes';
import {
  DEFAULT_INNER_CROP_FRACTION,
  DEFAULT_MAX_SAMPLES_PER_OBJECT,
  mapNormalizedBoxToDepthRoi,
  sampleDepthRegion,
} from './objectDepthAssociation';
import { evaluateSpatialConfidence } from './spatialConfidenceEstimator';
import type {
  ObjectSpatialEstimate,
  SpatialAssociationConfig,
  SpatialResult,
} from './spatialTypes';

export const DEFAULT_SPATIAL_CONFIG: SpatialAssociationConfig = {
  innerCropFraction: DEFAULT_INNER_CROP_FRACTION,
  minValidPixelCount: 4,
  minValidPixelRatio: 0.5,
  maxIqrRatio: 0.5,
  maxDepthStalenessMs: 2500,
  maxTimestampDeltaMs: 1500,
  minDetectionConfidence: 0.25,
  maxSamplesPerObject: DEFAULT_MAX_SAMPLES_PER_OBJECT,
};

/**
 * Pure stateless helper associating a `DetectionResult` with a `DepthMap`.
 * Never invents depth values for stale, mismatched, or invalid regions.
 */
export function associateDetectionsWithDepth(
  detectionResult: DetectionResult,
  depthMap: DepthMap,
  config: Partial<SpatialAssociationConfig> = {},
  nowMs: number = Math.max(detectionResult.timestampMs, depthMap.timestampMs),
): SpatialResult {
  const mergedConfig: SpatialAssociationConfig = {
    ...DEFAULT_SPATIAL_CONFIG,
    ...config,
  };

  const freshnessMs = Math.max(0, nowMs - depthMap.timestampMs);
  const timestampDeltaMs = Math.abs(detectionResult.timestampMs - depthMap.timestampMs);
  const frameStale =
    freshnessMs > mergedConfig.maxDepthStalenessMs ||
    timestampDeltaMs > mergedConfig.maxTimestampDeltaMs;

  const estimates: ObjectSpatialEstimate[] = [];

  for (const detection of detectionResult.detections) {
    if (
      !Number.isFinite(detection.confidence) ||
      detection.confidence < mergedConfig.minDetectionConfidence
    ) {
      continue;
    }

    const roi = mapNormalizedBoxToDepthRoi(detection.box, depthMap, mergedConfig.innerCropFraction);
    const sample = sampleDepthRegion(depthMap, roi, mergedConfig.maxSamplesPerObject);

    const evaluation = evaluateSpatialConfidence({
      sample,
      depthMap,
      freshnessMs,
      timestampDeltaMs,
      config: mergedConfig,
    });

    const suppressValue = evaluation.status === 'STALE' || evaluation.status === 'UNAVAILABLE';

    estimates.push({
      detectionId: detection.id,
      classId: detection.classId,
      label: detection.label,
      detectionConfidence: detection.confidence,
      box: detection.box,
      depthKind: depthMap.kind,
      relativeDepthMedian: suppressValue ? null : sample.median,
      relativeDepthP25: suppressValue ? null : sample.p25,
      relativeDepthP75: suppressValue ? null : sample.p75,
      relativeDepthIqr: suppressValue ? null : sample.iqr,
      validPixelCount: sample.validPixelCount,
      totalRoiPixels: sample.totalRoiPixels,
      validPixelRatio: sample.validPixelRatio,
      detectionTimestampMs: detectionResult.timestampMs,
      depthTimestampMs: depthMap.timestampMs,
      freshnessMs,
      timestampDeltaMs,
      qualityStatus: evaluation.status,
      depthConfidence: evaluation.depthConfidence,
      reasons: evaluation.reasons,
    });
  }

  return {
    frameId: detectionResult.frameId,
    timestampMs: nowMs,
    detectionTimestampMs: detectionResult.timestampMs,
    depthTimestampMs: depthMap.timestampMs,
    depthModelId: depthMap.modelId,
    depthKind: depthMap.kind,
    isStale: frameStale,
    estimates,
  };
}

/**
 * Stateful spatial result processor preventing older asynchronous
 * detection/depth pairs from overwriting newer `SpatialResult` outputs.
 */
export class SpatialResultProcessor {
  private readonly config: SpatialAssociationConfig;
  private lastDetectionTimestampMs = -Infinity;
  private lastDepthTimestampMs = -Infinity;

  constructor(config: Partial<SpatialAssociationConfig> = {}) {
    this.config = {
      ...DEFAULT_SPATIAL_CONFIG,
      ...config,
    };
  }

  public getConfig(): SpatialAssociationConfig {
    return this.config;
  }

  public process(
    detectionResult: DetectionResult,
    depthMap: DepthMap,
    nowMs: number = Math.max(detectionResult.timestampMs, depthMap.timestampMs),
  ): SpatialResult | null {
    // Reject strictly older out-of-order pairs so newer spatial results stay intact.
    if (
      detectionResult.timestampMs < this.lastDetectionTimestampMs &&
      depthMap.timestampMs < this.lastDepthTimestampMs
    ) {
      return null;
    }

    const result = associateDetectionsWithDepth(detectionResult, depthMap, this.config, nowMs);
    this.lastDetectionTimestampMs = Math.max(
      this.lastDetectionTimestampMs,
      detectionResult.timestampMs,
    );
    this.lastDepthTimestampMs = Math.max(this.lastDepthTimestampMs, depthMap.timestampMs);
    return result;
  }

  public reset(): void {
    this.lastDetectionTimestampMs = -Infinity;
    this.lastDepthTimestampMs = -Infinity;
  }
}
