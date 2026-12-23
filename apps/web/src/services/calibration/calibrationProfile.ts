import { areCalibrationParametersValid } from './calibrationModel';
import {
  CALIBRATION_SCHEMA_VERSION,
  type CalibrationFitResult,
  type CalibrationProfile,
  type CalibrationSample,
  type CalibrationValidationMetrics,
  type CameraConfiguration,
  type DistanceRejectionReason,
  type ProfileCompatibilityResult,
} from './calibrationTypes';

/**
 * Creates a default, explicitly UNVALIDATED calibration profile for the
 * current camera configuration. Does NOT mark any camera as calibrated.
 */
export function createUnvalidatedProfile(
  cameraConfig: CameraConfiguration,
  name = 'Unvalidated Local Profile',
): CalibrationProfile {
  return {
    schemaVersion: CALIBRATION_SCHEMA_VERSION,
    profileId: `prof-unvalidated-${Date.now()}`,
    name,
    status: 'UNVALIDATED',
    cameraConfig,
    calibrationModelVersion: 'none',
    parameters: null,
    validatedDistanceRange: null,
    relativeDepthDomain: null,
    datasetMetadata: {
      calibrationSampleCount: 0,
      validationSampleCount: 0,
      distinctDistanceLevels: 0,
      calibrationSampleIds: [],
      validationSampleIds: [],
    },
    validationMetrics: null,
    createdAtIso: new Date().toISOString(),
    calibratedAtIso: null,
    notes: ['No physical validation data collected yet. Do not treat as metric calibration.'],
  };
}

/**
 * Builds a versioned calibration profile from a fit result and held-out
 * validation metrics.
 *
 * Status remains `PRELIMINARY` whenever held-out validation is absent,
 * preliminary, or fails leakage checks.
 */
export function buildCalibrationProfile(
  name: string,
  cameraConfig: CameraConfiguration,
  fit: CalibrationFitResult,
  samples: readonly CalibrationSample[],
  validationMetrics: CalibrationValidationMetrics | null,
): CalibrationProfile {
  const calSamples = samples.filter((s) => s.split === 'calibration' && s.accepted);
  const valSamples = samples.filter((s) => s.split === 'validation' && s.accepted);
  const distinctLevels = new Set(calSamples.map((s) => s.groundTruthDistanceMeters.toFixed(2)))
    .size;

  const nowIso = new Date().toISOString();
  const validFit = fit.ok && areCalibrationParametersValid(fit.parameters, fit.relativeDepthDomain);

  let status: CalibrationProfile['status'] = 'INVALID';
  if (!validFit) {
    status = 'INVALID';
  } else if (!validationMetrics || validationMetrics.acceptedCount === 0) {
    status = 'UNVALIDATED';
  } else if (validationMetrics.isPreliminary || !validationMetrics.leakageCheckPassed) {
    status = 'PRELIMINARY';
  } else {
    status = 'VALIDATED';
  }

  return {
    schemaVersion: CALIBRATION_SCHEMA_VERSION,
    profileId: `prof-${Date.now()}`,
    name,
    status,
    cameraConfig,
    calibrationModelVersion: fit.calibrationModelVersion,
    parameters: validFit ? fit.parameters : null,
    validatedDistanceRange: validFit ? fit.validatedDistanceRange : null,
    relativeDepthDomain: validFit ? fit.relativeDepthDomain : null,
    datasetMetadata: {
      calibrationSampleCount: calSamples.length,
      validationSampleCount: valSamples.length,
      distinctDistanceLevels: distinctLevels,
      calibrationSampleIds: calSamples.map((s) => s.id),
      validationSampleIds: valSamples.map((s) => s.id),
    },
    validationMetrics,
    createdAtIso: nowIso,
    calibratedAtIso: validFit ? nowIso : null,
    notes: fit.reason ? [fit.reason] : [],
  };
}

/**
 * Checks whether `profile` is valid and compatible with the active camera and
 * depth model configuration. Material changes trigger `RECALIBRATION_REQUIRED`.
 */
export function checkProfileCompatibility(
  profile: CalibrationProfile | null,
  activeCamera: CameraConfiguration,
): ProfileCompatibilityResult {
  if (!profile) {
    return {
      compatible: false,
      status: 'UNVALIDATED',
      reasons: ['MISSING_PROFILE'],
      details: ['No calibration profile is loaded.'],
    };
  }

  const reasons: DistanceRejectionReason[] = [];
  const details: string[] = [];

  if (
    profile.status === 'INVALID' ||
    !areCalibrationParametersValid(profile.parameters, profile.relativeDepthDomain)
  ) {
    reasons.push('INVALID_PROFILE');
    details.push('Calibration profile parameters are missing or invalid.');
  } else if (profile.status === 'UNVALIDATED') {
    reasons.push('UNVALIDATED_PROFILE');
    details.push('Profile has not been validated against held-out ground-truth samples.');
  }

  const pc = profile.cameraConfig;
  if (pc.depthModelId !== activeCamera.depthModelId) {
    reasons.push('MODEL_MISMATCH');
    details.push(`Depth model changed (${pc.depthModelId} -> ${activeCamera.depthModelId}).`);
  }
  if (pc.preprocessingVersion !== activeCamera.preprocessingVersion) {
    reasons.push('MODEL_MISMATCH');
    details.push(
      `Preprocessing version changed (${pc.preprocessingVersion} -> ${activeCamera.preprocessingVersion}).`,
    );
  }
  if (pc.facingMode !== activeCamera.facingMode) {
    reasons.push('CAMERA_MISMATCH');
    details.push(`Camera facing mode changed (${pc.facingMode} -> ${activeCamera.facingMode}).`);
  }
  if (pc.videoWidth !== activeCamera.videoWidth || pc.videoHeight !== activeCamera.videoHeight) {
    reasons.push('CAMERA_MISMATCH');
    details.push(
      `Video resolution changed (${pc.videoWidth}x${pc.videoHeight} -> ${activeCamera.videoWidth}x${activeCamera.videoHeight}).`,
    );
  }
  if (
    (pc.zoomLevel ?? 1) !== (activeCamera.zoomLevel ?? 1) &&
    Math.abs((pc.zoomLevel ?? 1) - (activeCamera.zoomLevel ?? 1)) > 0.05
  ) {
    reasons.push('CAMERA_MISMATCH');
    details.push(`Camera zoom changed (${pc.zoomLevel ?? 1} -> ${activeCamera.zoomLevel ?? 1}).`);
  }

  const hasMismatch = reasons.includes('CAMERA_MISMATCH') || reasons.includes('MODEL_MISMATCH');
  const status = hasMismatch ? 'RECALIBRATION_REQUIRED' : profile.status;

  return {
    compatible: reasons.length === 0,
    status,
    reasons,
    details,
  };
}
