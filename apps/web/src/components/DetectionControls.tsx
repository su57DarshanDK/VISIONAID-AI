import React from 'react';
import { AlertCircle, Eraser, Loader2, Pause, Play, Sparkles } from 'lucide-react';
import type { DetectionEngineState, DetectionMetrics } from '../services/detection/detectionTypes';
import type { TranslationBundle } from '../i18n/translations';

interface DetectionControlsProps {
  readonly cameraActive: boolean;
  readonly detectionState: DetectionEngineState;
  readonly isLoopEnabled: boolean;
  readonly detectionCount: number;
  readonly metrics: DetectionMetrics;
  readonly errorMessage: string | null;
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
  readonly onStartDetection: () => void;
  readonly onPauseDetection: () => void;
  readonly onResumeDetection: () => void;
  readonly onClearDetections: () => void;
}

export function DetectionControls({
  cameraActive,
  detectionState,
  isLoopEnabled,
  detectionCount,
  metrics,
  errorMessage,
  t,
  highContrast,
  onStartDetection,
  onPauseDetection,
  onResumeDetection,
  onClearDetections,
}: DetectionControlsProps): React.ReactElement {
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';
  const isLoading = detectionState === 'LOADING_MODEL';
  const isPaused = detectionState === 'PAUSED';
  const isError = detectionState === 'ERROR';
  const isDetecting = isLoopEnabled && (detectionState === 'RUNNING' || detectionState === 'READY');

  const statusTone = isError
    ? 'bg-rose-500/20 text-rose-300 ring-rose-400/40'
    : isLoading
      ? 'bg-cyan-500/20 text-cyan-200 ring-cyan-400/40'
      : isDetecting
        ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40'
        : isPaused
          ? 'bg-amber-500/20 text-amber-200 ring-amber-400/40'
          : 'bg-slate-800 text-slate-300 ring-slate-600';

  const statusLabel = isDetecting ? t.detection.states.RUNNING : t.detection.states[detectionState];

  return (
    <section
      aria-labelledby="detection-controls-heading"
      className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h3
            id="detection-controls-heading"
            className="text-sm font-bold uppercase tracking-wide text-cyan-300"
          >
            {t.detection.heading}
          </h3>
        </div>
        <span
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${statusTone}`}
        >
          {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          {isError && <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{statusLabel}</span>
        </span>
      </div>

      {isError && errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
        >
          {errorMessage}
        </div>
      )}

      {!cameraActive && !isError && (
        <p className="text-xs text-slate-400">{t.detection.cameraRequiredNote}</p>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {isPaused && cameraActive ? (
          <button
            type="button"
            onClick={onResumeDetection}
            disabled={!cameraActive}
            aria-label={t.detection.resumeButton}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>{t.detection.resumeButton}</span>
          </button>
        ) : !isLoopEnabled ||
          isError ||
          detectionState === 'IDLE' ||
          detectionState === 'LOADING_MODEL' ? (
          <button
            type="button"
            onClick={onStartDetection}
            disabled={!cameraActive || isLoading}
            aria-label={isError ? t.detection.retryButton : t.detection.startButton}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>{isError ? t.detection.retryButton : t.detection.startButton}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onPauseDetection}
            aria-label={t.detection.pauseButton}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            <span>{t.detection.pauseButton}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onClearDetections}
          disabled={detectionCount === 0}
          aria-label={t.detection.clearButton}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-100 ring-1 ring-slate-600 transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-45 sm:col-span-2"
        >
          <Eraser className="h-4 w-4" aria-hidden="true" />
          <span>{t.detection.clearButton}</span>
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-slate-950/70 p-2.5 text-center ring-1 ring-white/5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {t.detection.countLabel}
          </p>
          <p className="mt-0.5 text-base font-extrabold text-white">{detectionCount}</p>
        </div>

        <div className="rounded-xl bg-slate-950/70 p-2.5 text-center ring-1 ring-white/5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {t.detection.latencyLabel}
          </p>
          <p className="mt-0.5 text-base font-extrabold text-cyan-300">
            {metrics.framesProcessed > 0 ? `${Math.round(metrics.lastInferenceMs)} ms` : '—'}
          </p>
        </div>

        <div className="rounded-xl bg-slate-950/70 p-2.5 text-center ring-1 ring-white/5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {t.detection.fpsLabel}
          </p>
          <p className="mt-0.5 text-base font-extrabold text-emerald-300">
            {metrics.framesProcessed > 0 ? metrics.fps.toFixed(1) : '—'}
          </p>
        </div>
      </div>
    </section>
  );
}
