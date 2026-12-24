import React from 'react';
import { Play, RefreshCw, Square } from 'lucide-react';
import type { CameraSnapshot } from '../services/camera/cameraTypes';
import type {
  Detection,
  DetectionEngineState,
  DetectionMetrics,
} from '../services/detection/detectionTypes';
import type {
  DepthConfidenceReport,
  DepthEngineState,
  DepthMap,
  DepthMetrics,
} from '../services/depth/depthTypes';
import type { SpatialResult } from '../services/spatial/spatialTypes';
import type {
  CalibrationProfile,
  CalibrationSample,
  CameraConfiguration,
} from '../services/calibration/calibrationTypes';
import type { TranslationBundle } from '../i18n/translations';
import { CameraPreview } from './CameraPreview';
import { DetectionControls } from './DetectionControls';
import { DepthDebugPanel } from './DepthDebugPanel';
import { SpatialDebugPanel } from './SpatialDebugPanel';
import { CalibrationDebugPanel } from './CalibrationDebugPanel';
import { HazardDebugPanel } from './HazardDebugPanel';
import { PhysicalValidationPanel } from './PhysicalValidationPanel';
import type { HazardDetectionResult, HazardEngineStatus } from '../services/hazards/hazardTypes';
import type { RuntimePerformanceSnapshot } from '../services/runtime/runtimePerformanceMonitor';
import type { SpeechStatusSnapshot } from '../services/speech/speechTypes';

const DEFAULT_HAZARD_STATUS: HazardEngineStatus = {
  state: 'IDLE',
  availability: 'MODEL_NOT_TRAINED',
  validationStatus: 'NOT_TRAINED_TEMPLATE',
  lastError:
    'Road hazard model is NOT_TRAINED_TEMPLATE; inference disabled until a trained model is provided.',
  framesProcessed: 0,
  framesDropped: 0,
  staleResultsDropped: 0,
  lastInferenceMs: 0,
  fps: 0,
};

interface CameraScreenProps {
  readonly snapshot: CameraSnapshot;
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
  readonly detections: readonly Detection[];
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly detectionState: DetectionEngineState;
  readonly isLoopEnabled: boolean;
  readonly detectionMetrics: DetectionMetrics;
  readonly detectionError: string | null;
  readonly depthState: DepthEngineState;
  readonly isDepthLoopEnabled: boolean;
  readonly depthMap: DepthMap | null;
  readonly depthSourceDataUrl: string | null;
  readonly depthConfidence: DepthConfidenceReport | null;
  readonly depthMetrics: DepthMetrics;
  readonly depthError: string | null;
  readonly spatialResult: SpatialResult | null;
  readonly cameraConfig: CameraConfiguration;
  readonly calibrationProfile: CalibrationProfile | null;
  readonly calibrationSamples: readonly CalibrationSample[];
  readonly hazardStatus?: HazardEngineStatus;
  readonly hazardResult?: HazardDetectionResult | null;
  readonly hazardWarningsEnabled?: boolean;
  readonly runtimePerf?: RuntimePerformanceSnapshot | null;
  readonly speechSnapshot?: SpeechStatusSnapshot | null;
  readonly onVideoElement: (videoEl: HTMLVideoElement | null) => void;
  readonly onStartCamera: () => void;
  readonly onStopCamera: () => void;
  readonly onSwitchCamera: () => void;
  readonly onStartDetection: () => void;
  readonly onPauseDetection: () => void;
  readonly onResumeDetection: () => void;
  readonly onClearDetections: () => void;
  readonly onStartDepth: () => void;
  readonly onPauseDepth: () => void;
  readonly onResumeDepth: () => void;
  readonly onStopDepth: () => void;
  readonly onAddCalibrationSample: (sample: CalibrationSample) => void;
  readonly onToggleCalibrationSample: (sampleId: string, accepted: boolean) => void;
  readonly onRemoveCalibrationSample: (sampleId: string) => void;
  readonly onClearCalibration: () => void;
  readonly onCalibrationProfileUpdated: (profile: CalibrationProfile) => void;
}

export function CameraScreen({
  snapshot,
  t,
  highContrast,
  detections,
  frameWidth,
  frameHeight,
  detectionState,
  isLoopEnabled,
  detectionMetrics,
  detectionError,
  depthState,
  isDepthLoopEnabled,
  depthMap,
  depthSourceDataUrl,
  depthConfidence,
  depthMetrics,
  depthError,
  spatialResult,
  cameraConfig,
  calibrationProfile,
  calibrationSamples,
  hazardStatus = DEFAULT_HAZARD_STATUS,
  hazardResult = null,
  hazardWarningsEnabled = false,
  runtimePerf = null,
  speechSnapshot = null,
  onVideoElement,
  onStartCamera,
  onStopCamera,
  onSwitchCamera,
  onStartDetection,
  onPauseDetection,
  onResumeDetection,
  onClearDetections,
  onStartDepth,
  onPauseDepth,
  onResumeDepth,
  onStopDepth,
  onAddCalibrationSample,
  onToggleCalibrationSample,
  onRemoveCalibrationSample,
  onClearCalibration,
  onCalibrationProfileUpdated,
}: CameraScreenProps): React.ReactElement {
  const isActive = snapshot.state === 'CAMERA_ACTIVE';
  const isRequesting = snapshot.state === 'REQUESTING_PERMISSION';
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  return (
    <section aria-labelledby="camera-heading" className="flex flex-col gap-4">
      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <h2 id="camera-heading" className="text-lg font-bold text-white">
          {t.camera.heading}
        </h2>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-slate-300">
            {t.camera.stateLabel}: <strong className="text-cyan-300">{snapshot.state}</strong>
          </span>
          <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {snapshot.facingMode === 'environment' ? t.camera.rearLabel : t.camera.frontLabel}
          </span>
        </div>
        {snapshot.activeTrackLabel && (
          <p className="mt-1.5 text-xs text-slate-400">Track: {snapshot.activeTrackLabel}</p>
        )}
      </div>

      <CameraPreview
        snapshot={snapshot}
        t={t}
        highContrast={highContrast}
        detections={detections}
        frameWidth={frameWidth}
        frameHeight={frameHeight}
        onVideoElement={onVideoElement}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={onStartCamera}
          disabled={isActive || isRequesting}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-cyan-500 px-4 py-3 text-base font-bold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
        >
          <Play className="h-5 w-5" aria-hidden="true" />
          <span>{t.camera.startCamera}</span>
        </button>

        <button
          type="button"
          onClick={onSwitchCamera}
          disabled={!isActive}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-slate-800 px-4 py-3 text-base font-bold text-white ring-1 ring-slate-600 transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RefreshCw className="h-5 w-5" aria-hidden="true" />
          <span>{t.camera.switchCamera}</span>
        </button>

        <button
          type="button"
          onClick={onStopCamera}
          disabled={!isActive && !isRequesting}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3 text-base font-bold text-white transition hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
        >
          <Square className="h-5 w-5" aria-hidden="true" />
          <span>{t.camera.stopCamera}</span>
        </button>
      </div>

      <DetectionControls
        cameraActive={isActive}
        detectionState={detectionState}
        isLoopEnabled={isLoopEnabled}
        detectionCount={detections.length}
        metrics={detectionMetrics}
        errorMessage={detectionError}
        t={t}
        highContrast={highContrast}
        onStartDetection={onStartDetection}
        onPauseDetection={onPauseDetection}
        onResumeDetection={onResumeDetection}
        onClearDetections={onClearDetections}
      />

      <DepthDebugPanel
        cameraActive={isActive}
        depthState={depthState}
        isLoopEnabled={isDepthLoopEnabled}
        depthMap={depthMap}
        sourceFrameDataUrl={depthSourceDataUrl}
        confidenceReport={depthConfidence}
        metrics={depthMetrics}
        errorMessage={depthError}
        highContrast={highContrast}
        onStartDepth={onStartDepth}
        onPauseDepth={onPauseDepth}
        onResumeDepth={onResumeDepth}
        onStopDepth={onStopDepth}
      />

      <SpatialDebugPanel spatialResult={spatialResult} highContrast={highContrast} />

      <CalibrationDebugPanel
        spatialResult={spatialResult}
        cameraConfig={cameraConfig}
        profile={calibrationProfile}
        samples={calibrationSamples}
        highContrast={highContrast}
        onAddSample={onAddCalibrationSample}
        onToggleSampleAccepted={onToggleCalibrationSample}
        onRemoveSample={onRemoveCalibrationSample}
        onClearAll={onClearCalibration}
        onProfileUpdated={onCalibrationProfileUpdated}
      />

      <HazardDebugPanel
        status={hazardStatus}
        result={hazardResult}
        depthAvailable={depthMap !== null}
        metricCalibrated={calibrationProfile !== null}
        warningsEnabled={hazardWarningsEnabled}
        highContrast={highContrast}
        cameraState={snapshot.state}
        detectionState={detectionState}
        depthState={depthState}
        speechSnapshot={speechSnapshot}
        runtimePerf={runtimePerf}
      />

      <PhysicalValidationPanel
        cameraState={snapshot.state}
        detectionState={detectionState}
        depthState={depthState}
        runtimePerf={runtimePerf}
        highContrast={highContrast}
      />
    </section>
  );
}
