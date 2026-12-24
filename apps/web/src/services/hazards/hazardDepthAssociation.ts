import { estimateMetricDistance } from '../calibration/metricDistanceEstimator';
import type { CalibrationProfile, CameraConfiguration } from '../calibration/calibrationTypes';
import type { DepthMap } from '../depth/depthTypes';
import {
  DEFAULT_INNER_CROP_FRACTION,
  DEFAULT_MAX_SAMPLES_PER_OBJECT,
  mapNormalizedBoxToDepthRoi,
  sampleDepthRegion,
} from '../spatial/objectDepthAssociation';
import { evaluateSpatialConfidence } from '../spatial/spatialConfidenceEstimator';
import type { ObjectSpatialEstimate, SpatialAssociationConfig } from '../spatial/spatialTypes';
import type { HazardDetection, HazardDetectionResult } from './hazardTypes';

export const DEFAULT_HAZARD_SPATIAL_CONFIG: SpatialAssociationConfig = {
  innerCropFraction: DEFAULT_INNER_CROP_FRACTION,
  minValidPixelCount: 16,
  minValidPixelRatio: 0.4,
  maxIqrRatio: 0.35,
  maxDepthStalenessMs: 1500,
  maxTimestampDeltaMs: 400,
  minDetectionConfidence: 0.45,
  maxSamplesPerObject: DEFAULT_MAX_SAMPLES_PER_OBJECT,
};

export interface HazardDepthAssociationOptions {
  readonly nowMs?: number;
  readonly config?: Partial<SpatialAssociationConfig>;
  readonly calibrationProfile?: CalibrationProfile | null;
  readonly activeCamera?: CameraConfiguration | null;
}

/**
 * Associates six-class hazard detections with the existing Depth Anything V2
 * relative-depth map.
 *
 * CRITICAL:
 * - Rejects stale or timestamp-mismatched depth frames.
 * - Never treats relative inverse depth as meters.
 * - Populates `calibratedDistanceMeters` ONLY when a validated, compatible
 *   metric calibration profile is explicitly provided and passes all checks.
 */
export function associateHazardsWithDepth(
  hazardResult: HazardDetectionResult,
  depthMap: DepthMap | null,
  options: HazardDepthAssociationOptions = {},
): HazardDetectionResult {
  if (!depthMap || hazardResult.hazards.length === 0) {
    return hazardResult;
  }

  const cfg: SpatialAssociationConfig = {
    ...DEFAULT_HAZARD_SPATIAL_CONFIG,
    ...options.config,
  };
  const nowMs = options.nowMs ?? Math.max(hazardResult.timestampMs, depthMap.timestampMs);
  const freshnessMs = Math.max(0, nowMs - depthMap.timestampMs);
  const timestampDeltaMs = Math.abs(hazardResult.timestampMs - depthMap.timestampMs);

  const enriched: HazardDetection[] = hazardResult.hazards.map((hazard) => {
    const roi = mapNormalizedBoxToDepthRoi(hazard.box, depthMap, cfg.innerCropFraction);
    const sample = sampleDepthRegion(depthMap, roi, cfg.maxSamplesPerObject);
    const evaluation = evaluateSpatialConfidence({
      sample,
      depthMap,
      freshnessMs,
      timestampDeltaMs,
      config: cfg,
    });

    const usableDepth = evaluation.status === 'GOOD' || evaluation.status === 'LOW_CONFIDENCE';
    const relativeDepthMedian = usableDepth ? sample.median : null;

    let calibratedDistanceMeters: number | null = null;
    let isMetricCalibrated = false;

    if (
      usableDepth &&
      options.calibrationProfile &&
      options.activeCamera &&
      relativeDepthMedian !== null
    ) {
      const spatialEstimate: ObjectSpatialEstimate = {
        detectionId: hazard.id,
        classId: hazard.classId,
        label: hazard.label,
        detectionConfidence: hazard.confidence,
        box: hazard.box,
        depthKind: depthMap.kind,
        relativeDepthMedian: sample.median,
        relativeDepthP25: sample.p25,
        relativeDepthP75: sample.p75,
        relativeDepthIqr: sample.iqr,
        validPixelCount: sample.validPixelCount,
        totalRoiPixels: sample.totalRoiPixels,
        validPixelRatio: sample.validPixelRatio,
        detectionTimestampMs: hazardResult.timestampMs,
        depthTimestampMs: depthMap.timestampMs,
        freshnessMs,
        timestampDeltaMs,
        qualityStatus: evaluation.status,
        depthConfidence: evaluation.depthConfidence,
        reasons: evaluation.reasons,
      };
      const metric = estimateMetricDistance(
        spatialEstimate,
        options.calibrationProfile,
        options.activeCamera,
        { nowMs },
      );
      if (metric.rejectionReasons.length === 0 && metric.estimatedDistanceMeters !== null) {
        calibratedDistanceMeters = metric.estimatedDistanceMeters;
        isMetricCalibrated = true;
      }
    }

    return {
      ...hazard,
      relativeDepthMedian,
      depthQualityStatus: evaluation.status,
      depthConfidence: evaluation.depthConfidence,
      calibratedDistanceMeters,
      isMetricCalibrated,
    };
  });

  return {
    ...hazardResult,
    hazards: enriched,
  };
}
