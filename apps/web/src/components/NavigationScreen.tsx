import React from 'react';
import { Compass, MapPin, Navigation } from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';

interface NavigationScreenProps {
  readonly t: TranslationBundle;
  readonly highContrast: boolean;
}

/**
 * Separate Navigation section kept independent from the primary camera-first
 * Assist experience. Clearly reports that GPS routing is not yet implemented.
 */
export function NavigationScreen({ t, highContrast }: NavigationScreenProps): React.ReactElement {
  const cardBorder = highContrast ? 'border-2 border-cyan-300' : 'border border-navyBorder';

  return (
    <section aria-labelledby="navigation-heading" className="flex flex-col gap-3">
      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Navigation className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h2 id="navigation-heading" className="text-lg font-bold text-white">
              {t.navigation.heading}
            </h2>
          </div>
          <span className="rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/40">
            {t.navigation.plannedBadge}
          </span>
        </div>
        <p className="mt-1.5 text-sm text-slate-300">{t.navigation.subtitle}</p>
      </div>

      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          <MapPin className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>{t.navigation.gpsLabel}</span>
        </div>
        <p className="mt-1.5 text-sm font-bold text-amber-200">{t.navigation.gpsValue}</p>
      </div>

      <div className={`rounded-2xl bg-navyCard p-4 ${cardBorder}`}>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          <Compass className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>{t.navigation.destinationLabel}</span>
        </div>
        <p className="mt-1.5 text-sm font-bold text-amber-200">{t.navigation.destinationValue}</p>
      </div>

      <div className="rounded-2xl border border-amber-500/40 bg-amber-950/35 p-4 text-xs leading-relaxed text-amber-200">
        {t.navigation.safetyNote}
      </div>
    </section>
  );
}
