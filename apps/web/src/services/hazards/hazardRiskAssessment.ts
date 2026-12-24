import type {
  HazardDetection,
  HazardLabel,
  HazardRiskAssessment,
  HazardRiskLevel,
} from './hazardTypes';

/**
 * Category base severity weights in [0, 1] reflecting pedestrian injury potential.
 * Does NOT represent collision probability or walking-path occupancy.
 */
export const HAZARD_CATEGORY_SEVERITY: Record<HazardLabel, number> = {
  UNCOVERED_MANHOLE: 0.95,
  OPEN_DRAIN: 0.9,
  POTHOLE: 0.75,
  CONSTRUCTION_OBSTACLE: 0.7,
  BROKEN_FOOTPATH: 0.6,
  ROAD_DEBRIS: 0.55,
};

/**
 * Deterministic, conservative risk scoring for a single `HazardDetection`.
 *
 * Formula (when evidence is sufficient):
 *   score = 0.40 * categorySeverity
 *         + 0.25 * detectionConfidence
 *         + 0.20 * depthConfidence
 *         + 0.15 * persistenceFactor (min(1, consecutiveHits / 3))
 *   plus a +0.10 proximity bonus ONLY when `isMetricCalibrated` is true and
 *   `calibratedDistanceMeters <= 2.5`.
 *
 * Returns `UNKNOWN` whenever detection validity is not `'VALID'` or depth
 * evidence is `'UNAVAILABLE'`, `'STALE'`, or `'INSUFFICIENT_SAMPLES'`.
 */
export function assessHazardRisk(hazard: HazardDetection): HazardRiskAssessment {
  const reasons: string[] = [];

  if (hazard.validity === 'STALE') {
    reasons.push('Detection frame is stale.');
    return {
      detectionId: hazard.id,
      label: hazard.label,
      riskLevel: 'UNKNOWN',
      score: null,
      reasons,
      isActionableForVoice: false,
    };
  }

  if (hazard.validity === 'LOW_CONFIDENCE_CANDIDATE') {
    reasons.push('Detection confidence is below threshold.');
    return {
      detectionId: hazard.id,
      label: hazard.label,
      riskLevel: 'UNKNOWN',
      score: null,
      reasons,
      isActionableForVoice: false,
    };
  }

  if (
    hazard.depthQualityStatus === 'UNAVAILABLE' ||
    hazard.depthQualityStatus === 'STALE' ||
    hazard.depthQualityStatus === 'INSUFFICIENT_SAMPLES'
  ) {
    reasons.push(`Depth evidence insufficient (${hazard.depthQualityStatus}).`);
    return {
      detectionId: hazard.id,
      label: hazard.label,
      riskLevel: 'UNKNOWN',
      score: null,
      reasons,
      isActionableForVoice: false,
    };
  }

  const categoryWeight = HAZARD_CATEGORY_SEVERITY[hazard.label];
  const persistenceFactor = Math.min(1, Math.max(0, hazard.consecutiveHits / 3));

  let score =
    0.4 * categoryWeight +
    0.25 * Math.min(1, Math.max(0, hazard.confidence)) +
    0.2 * Math.min(1, Math.max(0, hazard.depthConfidence)) +
    0.15 * persistenceFactor;

  if (
    hazard.isMetricCalibrated &&
    hazard.calibratedDistanceMeters !== null &&
    hazard.calibratedDistanceMeters <= 2.5
  ) {
    score = Math.min(1, score + 0.1);
    reasons.push('Within 2.5m calibrated proximity.');
  } else {
    reasons.push('Metric calibration unavailable; proximity not assumed.');
  }

  let riskLevel: HazardRiskLevel;
  if (score >= 0.85) {
    riskLevel = 'CRITICAL';
  } else if (score >= 0.7) {
    riskLevel = 'HIGH';
  } else if (score >= 0.5) {
    riskLevel = 'MEDIUM';
  } else {
    riskLevel = 'LOW';
  }

  const isActionableForVoice =
    riskLevel === 'CRITICAL' || riskLevel === 'HIGH' || riskLevel === 'MEDIUM';

  return {
    detectionId: hazard.id,
    label: hazard.label,
    riskLevel,
    score: Math.round(score * 1000) / 1000,
    reasons,
    isActionableForVoice,
  };
}
