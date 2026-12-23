import React from 'react';
import { SUPPORTED_LANGUAGES, type SupportedLanguageCode } from '@visionaid/shared-contracts';
import type { TranslationBundle } from '../i18n/translations';

interface SettingsScreenProps {
  readonly language: SupportedLanguageCode;
  readonly voiceWarningEnabled: boolean;
  readonly speechVolume: number;
  readonly highContrast: boolean;
  readonly largeText: boolean;
  readonly t: TranslationBundle;
  readonly onChangeLanguage: (code: SupportedLanguageCode) => void;
  readonly onToggleVoiceWarning: (enabled: boolean) => void;
  readonly onChangeVolume: (volume: number) => void;
  readonly onToggleHighContrast: (enabled: boolean) => void;
  readonly onToggleLargeText: (enabled: boolean) => void;
}

export function SettingsScreen({
  language,
  voiceWarningEnabled,
  speechVolume,
  highContrast,
  largeText,
  t,
  onChangeLanguage,
  onToggleVoiceWarning,
  onChangeVolume,
  onToggleHighContrast,
  onToggleLargeText,
}: SettingsScreenProps): React.ReactElement {
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  return (
    <section aria-labelledby="settings-heading" className="flex flex-col gap-4">
      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <h2 id="settings-heading" className="text-lg font-bold text-white">
          {t.settings.heading}
        </h2>
      </div>

      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <h3 className="text-sm font-bold uppercase tracking-wide text-cyan-300">
          {t.settings.languageSection}
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const selected = language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                aria-pressed={selected}
                onClick={() => onChangeLanguage(lang.code)}
                className={`flex min-h-[52px] items-center justify-between rounded-xl px-4 py-3 text-left font-semibold transition focus:outline-none focus:ring-2 focus:ring-cyan-300 ${
                  selected
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-900 text-slate-100 ring-1 ring-slate-700 hover:bg-slate-800'
                }`}
              >
                <span>{lang.englishName}</span>
                <span className="text-sm opacity-90">{lang.nativeName}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-4`}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-base font-semibold text-white">{t.settings.voiceWarningLabel}</p>
            <p className="mt-0.5 text-xs text-slate-400">{t.settings.voiceWarningNote}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={voiceWarningEnabled}
            aria-label={t.settings.voiceWarningLabel}
            onClick={() => onToggleVoiceWarning(!voiceWarningEnabled)}
            className={`min-h-[44px] min-w-[72px] rounded-full px-3 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-cyan-300 ${
              voiceWarningEnabled ? 'bg-cyan-500 text-slate-950' : 'bg-slate-700 text-slate-200'
            }`}
          >
            {voiceWarningEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between text-sm font-semibold text-slate-200">
            <label htmlFor="speech-volume-slider">{t.settings.speechVolumeLabel}</label>
            <span className="text-cyan-300">{speechVolume}%</span>
          </div>
          <input
            id="speech-volume-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={speechVolume}
            onChange={(event) => onChangeVolume(Number(event.target.value))}
            className="mt-2 h-10 w-full cursor-pointer accent-cyan-400"
          />
        </div>
      </div>

      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder} flex flex-col gap-3`}>
        <h3 className="text-sm font-bold uppercase tracking-wide text-cyan-300">
          {t.settings.accessibilitySection}
        </h3>

        <div className="flex items-center justify-between gap-4">
          <span className="text-base font-medium text-white">{t.settings.highContrastLabel}</span>
          <button
            type="button"
            role="switch"
            aria-checked={highContrast}
            aria-label={t.settings.highContrastLabel}
            onClick={() => onToggleHighContrast(!highContrast)}
            className={`min-h-[44px] min-w-[72px] rounded-full px-3 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-cyan-300 ${
              highContrast ? 'bg-cyan-500 text-slate-950' : 'bg-slate-700 text-slate-200'
            }`}
          >
            {highContrast ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="text-base font-medium text-white">{t.settings.largeTextLabel}</span>
          <button
            type="button"
            role="switch"
            aria-checked={largeText}
            aria-label={t.settings.largeTextLabel}
            onClick={() => onToggleLargeText(!largeText)}
            className={`min-h-[44px] min-w-[72px] rounded-full px-3 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-cyan-300 ${
              largeText ? 'bg-cyan-500 text-slate-950' : 'bg-slate-700 text-slate-200'
            }`}
          >
            {largeText ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </section>
  );
}
