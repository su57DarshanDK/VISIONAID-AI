import React from 'react';
import { Mic, MicOff, Search, X } from 'lucide-react';
import type { SearchTarget, VoiceInputSnapshot } from '../services/speech/voiceCommandTypes';
import type { TranslationBundle } from '../i18n/translations';

interface VoiceCommandPanelProps {
  readonly voiceSnapshot: VoiceInputSnapshot;
  readonly activeSearchTarget: SearchTarget | null;
  readonly lastFeedback: string | null;
  readonly awaitingStopConfirmation: boolean;
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
  readonly onStartListening: () => void;
  readonly onStopListening: () => void;
  readonly onCancelSearch: () => void;
}

export function VoiceCommandPanel({
  voiceSnapshot,
  activeSearchTarget,
  lastFeedback,
  awaitingStopConfirmation,
  t,
  highContrast,
  onStartListening,
  onStopListening,
  onCancelSearch,
}: VoiceCommandPanelProps): React.ReactElement {
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';
  const isListening = voiceSnapshot.state === 'LISTENING';
  const isUnavailable = !voiceSnapshot.supported || voiceSnapshot.state === 'UNAVAILABLE';

  const statusTone = isListening
    ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40'
    : voiceSnapshot.state === 'PERMISSION_DENIED' || voiceSnapshot.state === 'ERROR'
      ? 'bg-rose-500/20 text-rose-300 ring-rose-400/40'
      : isUnavailable
        ? 'bg-amber-500/20 text-amber-200 ring-amber-400/40'
        : 'bg-slate-800 text-slate-300 ring-slate-600';

  return (
    <section
      aria-labelledby="voice-commands-heading"
      className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isListening ? (
            <Mic className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          ) : (
            <MicOff className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          )}
          <h3
            id="voice-commands-heading"
            className="text-sm font-bold uppercase tracking-wide text-cyan-300"
          >
            {t.voiceCommands.heading}
          </h3>
        </div>
        <span
          role="status"
          aria-live="polite"
          className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${statusTone}`}
        >
          {t.voiceCommands.states[voiceSnapshot.state]}
        </span>
      </div>

      {isUnavailable && <p className="text-xs text-amber-200">{t.voiceCommands.unavailableNote}</p>}

      {voiceSnapshot.lastError && !isUnavailable && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
        >
          {voiceSnapshot.lastError}
        </p>
      )}

      {awaitingStopConfirmation && (
        <p
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-200"
        >
          {t.voiceCommands.confirmStopNote}
        </p>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {isListening ? (
          <button
            type="button"
            onClick={onStopListening}
            aria-label={t.voiceCommands.stopButton}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-300"
          >
            <MicOff className="h-4 w-4" aria-hidden="true" />
            <span>{t.voiceCommands.stopButton}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartListening}
            disabled={isUnavailable}
            aria-label={t.voiceCommands.listenButton}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-cyan-500/40 transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Mic className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <span>{t.voiceCommands.listenButton}</span>
          </button>
        )}

        {activeSearchTarget && (
          <button
            type="button"
            onClick={onCancelSearch}
            aria-label={t.voiceCommands.cancelSearchButton}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-bold text-amber-200 ring-1 ring-amber-400/40 transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>
              {t.voiceCommands.cancelSearchButton} ({activeSearchTarget.label})
            </span>
          </button>
        )}
      </div>

      {activeSearchTarget && (
        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {t.voiceCommands.searchingLabel}: {activeSearchTarget.label}
          </span>
        </div>
      )}

      {(voiceSnapshot.lastTranscript || lastFeedback) && (
        <div className="rounded-xl bg-slate-950/70 p-2.5 text-xs text-slate-300 ring-1 ring-white/5">
          {voiceSnapshot.lastTranscript && (
            <p>
              <span className="font-semibold text-slate-400">
                {t.voiceCommands.transcriptLabel}:{' '}
              </span>
              {voiceSnapshot.lastTranscript}
            </p>
          )}
          {lastFeedback && (
            <p className="mt-1">
              <span className="font-semibold text-slate-400">{t.voiceCommands.resultLabel}: </span>
              <span className="text-cyan-200">{lastFeedback}</span>
            </p>
          )}
        </div>
      )}

      <p className="text-[11px] text-slate-400">{t.voiceCommands.privacyNote}</p>
    </section>
  );
}
