import React from 'react';
import { Play, RefreshCw, Square } from 'lucide-react';
import type { CameraSnapshot } from '../services/camera/cameraTypes';
import type {
  Detection,
  DetectionEngineState,
  DetectionMetrics,
} from '../services/detection/detectionTypes';
import type { TranslationBundle } from '../i18n/translations';
import { CameraPreview } from './CameraPreview';
import { DetectionControls } from './DetectionControls';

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
  readonly onVideoElement: (videoEl: HTMLVideoElement | null) => void;
  readonly onStartCamera: () => void;
  readonly onStopCamera: () => void;
  readonly onSwitchCamera: () => void;
  readonly onStartDetection: () => void;
  readonly onPauseDetection: () => void;
  readonly onResumeDetection: () => void;
  readonly onClearDetections: () => void;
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
  onVideoElement,
  onStartCamera,
  onStopCamera,
  onSwitchCamera,
  onStartDetection,
  onPauseDetection,
  onResumeDetection,
  onClearDetections,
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
    </section>
  );
}
