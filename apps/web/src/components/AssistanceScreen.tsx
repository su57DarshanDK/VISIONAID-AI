import React from 'react';
import {
  AlertCircle,
  Camera,
  Cpu,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  Search,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { CameraSnapshot } from '../services/camera/cameraTypes';
import type { Detection, DetectionEngineState } from '../services/detection/detectionTypes';
import type { SpeechStatusSnapshot } from '../services/speech/speechTypes';
import type {
  MicrophonePermissionState,
  SearchTarget,
  VoiceInputSnapshot,
} from '../services/speech/voiceCommandTypes';
import type { TranslationBundle } from '../i18n/translations';
import { CameraPreview } from './CameraPreview';

interface AssistanceScreenProps {
  readonly snapshot: CameraSnapshot;
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
  readonly detections: readonly Detection[];
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly detectionState: DetectionEngineState;
  readonly isLoopEnabled: boolean;
  readonly detectionError: string | null;
  readonly micPermissionState: MicrophonePermissionState;
  readonly micPermissionError: string | null;
  readonly voiceSnapshot: VoiceInputSnapshot;
  readonly speechSnapshot: SpeechStatusSnapshot;
  readonly activeSearchTarget: SearchTarget | null;
  readonly lastCommandFeedback: string | null;
  readonly awaitingStopConfirmation: boolean;
  readonly onVideoElement: (videoEl: HTMLVideoElement | null) => void;
  readonly onStartAssistance: () => void;
  readonly onStopAssistance: () => void;
  readonly onStartDetection: () => void;
  readonly onPauseDetection: () => void;
  readonly onResumeDetection: () => void;
  readonly onStartListening: () => void;
  readonly onStopListening: () => void;
  readonly onCancelSearch: () => void;
}

export function AssistanceScreen({
  snapshot,
  t,
  highContrast,
  detections,
  frameWidth,
  frameHeight,
  detectionState,
  isLoopEnabled,
  detectionError,
  micPermissionState,
  micPermissionError,
  voiceSnapshot,
  speechSnapshot,
  activeSearchTarget,
  lastCommandFeedback,
  awaitingStopConfirmation,
  onVideoElement,
  onStartAssistance,
  onStopAssistance,
  onStartDetection,
  onPauseDetection,
  onResumeDetection,
  onStartListening,
  onStopListening,
  onCancelSearch,
}: AssistanceScreenProps): React.ReactElement {
  const isActive = snapshot.state === 'CAMERA_ACTIVE';
  const isRequesting = snapshot.state === 'REQUESTING_PERMISSION';
  const isListening = voiceSnapshot.state === 'LISTENING';
  const isSpeaking = speechSnapshot.state === 'SPEAKING';
  const voiceUnavailable = !voiceSnapshot.supported || voiceSnapshot.state === 'UNAVAILABLE';
  const canListen =
    !voiceUnavailable && micPermissionState !== 'DENIED' && micPermissionState !== 'UNAVAILABLE';

  const isDetecting =
    isActive && isLoopEnabled && (detectionState === 'READY' || detectionState === 'RUNNING');
  const isPaused = isActive && detectionState === 'PAUSED';
  const isError = detectionState === 'ERROR';
  const isLoading = detectionState === 'LOADING_MODEL';

  const micLabel = isListening
    ? t.voiceCommands.states.LISTENING
    : t.assistance.micStates[micPermissionState];

  const spokenText = lastCommandFeedback ?? speechSnapshot.lastSpokenText;

  const topOverlay = (
    <div className="flex flex-wrap items-center justify-between gap-1.5">
      <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/85 px-2.5 py-1 text-[11px] font-bold text-slate-100 ring-1 ring-white/15 backdrop-blur">
        <Camera
          className={`h-3.5 w-3.5 ${isActive ? 'text-emerald-400' : 'text-slate-400'}`}
          aria-hidden="true"
        />
        <span>{t.camera.states[snapshot.state]}</span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 backdrop-blur ${
            isListening
              ? 'bg-emerald-950/90 text-emerald-200 ring-emerald-400/50'
              : micPermissionState === 'DENIED' || micPermissionState === 'ERROR'
                ? 'bg-rose-950/90 text-rose-200 ring-rose-400/50'
                : micPermissionState === 'GRANTED'
                  ? 'bg-slate-950/85 text-cyan-200 ring-cyan-400/40'
                  : 'bg-slate-950/85 text-slate-300 ring-white/15'
          }`}
        >
          {isListening || micPermissionState === 'GRANTED' ? (
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{micLabel}</span>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/85 px-2.5 py-1 text-[11px] font-bold text-cyan-200 ring-1 ring-white/15 backdrop-blur">
          <Cpu className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
          <span>{t.detection.states[detectionState]}</span>
        </div>
      </div>
    </div>
  );

  const bottomOverlay =
    isListening || isSpeaking || spokenText || voiceSnapshot.lastTranscript ? (
      <div className="flex flex-col gap-1 rounded-xl bg-slate-950/85 px-3 py-2 text-xs text-slate-100 ring-1 ring-white/15 backdrop-blur">
        {voiceSnapshot.lastTranscript && (
          <p className="truncate text-slate-300">
            <span className="font-semibold text-slate-400">
              {t.voiceCommands.transcriptLabel}:{' '}
            </span>
            {voiceSnapshot.lastTranscript}
          </p>
        )}
        {spokenText && (
          <div className="flex items-center gap-1.5 text-cyan-200">
            <Volume2
              className={`h-3.5 w-3.5 shrink-0 ${isSpeaking ? 'animate-pulse text-emerald-300' : 'text-cyan-400'}`}
              aria-hidden="true"
            />
            <p className="line-clamp-2 font-medium">{spokenText}</p>
          </div>
        )}
      </div>
    ) : undefined;

  return (
    <section aria-labelledby="assistance-heading" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 id="assistance-heading" className="sr-only">
            {t.assistance.heading}
          </h2>
          <p className="text-sm font-bold text-cyan-300" role="status" aria-live="polite">
            {isActive ? t.assistance.statusActive : t.assistance.statusIdle}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
            isActive
              ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
              : 'bg-slate-800 text-slate-300 ring-1 ring-slate-600'
          }`}
        >
          {isActive ? 'LIVE' : 'IDLE'}
        </span>
      </div>

      <CameraPreview
        snapshot={snapshot}
        t={t}
        highContrast={highContrast}
        immersive
        detections={detections}
        frameWidth={frameWidth}
        frameHeight={frameHeight}
        onVideoElement={onVideoElement}
        topOverlay={topOverlay}
        bottomOverlay={bottomOverlay}
      />

      {awaitingStopConfirmation && (
        <p
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-200"
        >
          {t.voiceCommands.confirmStopNote}
        </p>
      )}

      {(detectionError || micPermissionError || (voiceSnapshot.lastError && !voiceUnavailable)) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{detectionError || micPermissionError || voiceSnapshot.lastError}</span>
        </div>
      )}

      {voiceUnavailable && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-xs text-amber-200">
          {t.voiceCommands.unavailableNote}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {!isActive ? (
          <button
            type="button"
            onClick={onStartAssistance}
            disabled={isRequesting}
            aria-label={t.assistance.startButton}
            className="col-span-2 flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl bg-cyan-500 px-5 py-3.5 text-base font-extrabold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            <Play className="h-5 w-5" aria-hidden="true" />
            <span>{t.assistance.startButton}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStopAssistance}
            aria-label={t.assistance.stopButton}
            className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-300"
          >
            <Square className="h-4 w-4" aria-hidden="true" />
            <span>{t.assistance.stopButton}</span>
          </button>
        )}

        {isActive &&
          (isListening ? (
            <button
              type="button"
              onClick={onStopListening}
              aria-label={t.voiceCommands.stopButton}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
            >
              <MicOff className="h-4 w-4" aria-hidden="true" />
              <span>{t.voiceCommands.stopButton}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartListening}
              disabled={!canListen}
              aria-label={t.voiceCommands.listenButton}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-cyan-500 px-4 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>{t.voiceCommands.listenButton}</span>
            </button>
          ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {!isDetecting && !isPaused && !isError ? (
          <button
            type="button"
            onClick={onStartDetection}
            disabled={!isActive || isLoading}
            aria-label={t.detection.startButton}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-navyCard px-3.5 py-2 text-xs font-bold text-cyan-200 ring-1 ring-cyan-500/35 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.detection.startButton}</span>
          </button>
        ) : isPaused ? (
          <button
            type="button"
            onClick={onResumeDetection}
            aria-label={t.detection.resumeButton}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600/25 px-3.5 py-2 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/40 transition hover:bg-emerald-600/35 focus:outline-none focus:ring-2 focus:ring-emerald-300"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.detection.resumeButton}</span>
          </button>
        ) : isError ? (
          <button
            type="button"
            onClick={onStartDetection}
            aria-label={t.detection.retryButton}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-600/25 px-3.5 py-2 text-xs font-bold text-amber-200 ring-1 ring-amber-400/40 transition hover:bg-amber-600/35 focus:outline-none focus:ring-2 focus:ring-amber-300"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.detection.retryButton}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onPauseDetection}
            aria-label={t.detection.pauseButton}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-navyCard px-3.5 py-2 text-xs font-bold text-amber-200 ring-1 ring-amber-400/40 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300"
          >
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.detection.pauseButton}</span>
          </button>
        )}

        {activeSearchTarget && (
          <button
            type="button"
            onClick={onCancelSearch}
            aria-label={t.voiceCommands.cancelSearchButton}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-navyCard px-3 py-2 text-xs font-bold text-amber-200 ring-1 ring-amber-400/40"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{activeSearchTarget.label}</span>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
