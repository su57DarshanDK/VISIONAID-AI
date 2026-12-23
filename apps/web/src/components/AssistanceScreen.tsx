import React from 'react';
import { Camera, Globe, MicOff, Play, Square } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type SupportedLanguageCode } from '@visionaid/shared-contracts';
import type { CameraSnapshot } from '../services/camera/cameraTypes';
import type {
  Detection,
  DetectionEngineState,
  DetectionMetrics,
} from '../services/detection/detectionTypes';
import type { SearchTarget, VoiceInputSnapshot } from '../services/speech/voiceCommandTypes';
import type { TranslationBundle } from '../i18n/translations';
import { CameraPreview } from './CameraPreview';
import { DetectionControls } from './DetectionControls';
import { VoiceCommandPanel } from './VoiceCommandPanel';

interface AssistanceScreenProps {
  readonly snapshot: CameraSnapshot;
  readonly language: SupportedLanguageCode;
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
  readonly detections: readonly Detection[];
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly detectionState: DetectionEngineState;
  readonly isLoopEnabled: boolean;
  readonly detectionMetrics: DetectionMetrics;
  readonly detectionError: string | null;
  readonly voiceSnapshot: VoiceInputSnapshot;
  readonly activeSearchTarget: SearchTarget | null;
  readonly lastCommandFeedback: string | null;
  readonly awaitingStopConfirmation: boolean;
  readonly onVideoElement: (videoEl: HTMLVideoElement | null) => void;
  readonly onStartAssistance: () => void;
  readonly onStopAssistance: () => void;
  readonly onStartDetection: () => void;
  readonly onPauseDetection: () => void;
  readonly onResumeDetection: () => void;
  readonly onClearDetections: () => void;
  readonly onStartListening: () => void;
  readonly onStopListening: () => void;
  readonly onCancelSearch: () => void;
}

export function AssistanceScreen({
  snapshot,
  language,
  t,
  highContrast,
  detections,
  frameWidth,
  frameHeight,
  detectionState,
  isLoopEnabled,
  detectionMetrics,
  detectionError,
  voiceSnapshot,
  activeSearchTarget,
  lastCommandFeedback,
  awaitingStopConfirmation,
  onVideoElement,
  onStartAssistance,
  onStopAssistance,
  onStartDetection,
  onPauseDetection,
  onResumeDetection,
  onClearDetections,
  onStartListening,
  onStopListening,
  onCancelSearch,
}: AssistanceScreenProps): React.ReactElement {
  const isActive = snapshot.state === 'CAMERA_ACTIVE';
  const isRequesting = snapshot.state === 'REQUESTING_PERMISSION';
  const langDescriptor = SUPPORTED_LANGUAGES.find((item) => item.code === language);
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  return (
    <section aria-labelledby="assistance-heading" className="flex flex-col gap-4">
      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="assistance-heading" className="text-lg font-bold text-white">
              {t.assistance.heading}
            </h2>
            <p
              className="mt-0.5 text-sm font-medium text-cyan-300"
              role="status"
              aria-live="polite"
            >
              {isActive ? t.assistance.statusActive : t.assistance.statusIdle}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
              isActive
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                : 'bg-slate-800 text-slate-300 ring-1 ring-slate-600'
            }`}
          >
            {isActive ? 'LIVE' : 'IDLE'}
          </span>
        </div>
      </div>

      <CameraPreview
        snapshot={snapshot}
        t={t}
        highContrast={highContrast}
        compact
        detections={detections}
        frameWidth={frameWidth}
        frameHeight={frameHeight}
        onVideoElement={onVideoElement}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onStartAssistance}
          disabled={isActive || isRequesting}
          aria-label={t.assistance.startButton}
          className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl bg-cyan-500 px-5 py-3.5 text-base font-bold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400 disabled:shadow-none"
        >
          <Play className="h-5 w-5" aria-hidden="true" />
          <span>{t.assistance.startButton}</span>
        </button>

        <button
          type="button"
          onClick={onStopAssistance}
          disabled={!isActive && !isRequesting}
          aria-label={t.assistance.stopButton}
          className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl bg-rose-600 px-5 py-3.5 text-base font-bold text-white transition hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
        >
          <Square className="h-5 w-5" aria-hidden="true" />
          <span>{t.assistance.stopButton}</span>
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

      <VoiceCommandPanel
        voiceSnapshot={voiceSnapshot}
        activeSearchTarget={activeSearchTarget}
        lastFeedback={lastCommandFeedback}
        awaitingStopConfirmation={awaitingStopConfirmation}
        t={t}
        highContrast={highContrast}
        onStartListening={onStartListening}
        onStopListening={onStopListening}
        onCancelSearch={onCancelSearch}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className={`rounded-xl bg-navyCard p-3.5 ${cardBorder}`}>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <Camera className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>{t.assistance.cameraStatusLabel}</span>
          </div>
          <p className="mt-1.5 text-sm font-bold text-white">{t.camera.states[snapshot.state]}</p>
        </div>

        <div className={`rounded-xl bg-navyCard p-3.5 ${cardBorder}`}>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <MicOff className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>{t.assistance.micStatusLabel}</span>
          </div>
          <p className="mt-1.5 text-sm font-bold text-slate-200">{t.assistance.micNotRequested}</p>
        </div>

        <div className={`rounded-xl bg-navyCard p-3.5 ${cardBorder}`}>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <Globe className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>{t.assistance.languageLabel}</span>
          </div>
          <p className="mt-1.5 text-sm font-bold text-white">
            {langDescriptor
              ? `${langDescriptor.englishName} (${langDescriptor.nativeName})`
              : language}
          </p>
        </div>
      </div>

      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <h3 className="text-sm font-bold uppercase tracking-wide text-cyan-300">
          {t.assistance.guidanceTitle}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{t.assistance.guidanceBody}</p>
      </div>
    </section>
  );
}
