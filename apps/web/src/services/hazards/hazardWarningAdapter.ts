import type { SpeechLocale, SpeechPriority } from '../speech/speechTypes';
import type {
  HazardDetection,
  HazardLabel,
  HazardModelValidationStatus,
  HazardRiskAssessment,
} from './hazardTypes';

/**
 * Multilingual warning templates for all six locked hazard classes.
 *
 * REVIEW_STATUS: PENDING_NATIVE_SPEAKER_REVIEW for Kannada (kn-IN) and Hindi (hi-IN).
 * Templates NEVER claim metric distances or safe walking directions.
 */
export const HAZARD_WARNING_TEMPLATES: Record<SpeechLocale, Record<HazardLabel, string>> = {
  'en-IN': {
    POTHOLE: 'Caution: possible pothole detected ahead.',
    OPEN_DRAIN: 'Warning: possible open drain detected ahead.',
    UNCOVERED_MANHOLE: 'Warning: possible uncovered manhole detected ahead.',
    BROKEN_FOOTPATH: 'Caution: possible broken footpath detected ahead.',
    ROAD_DEBRIS: 'Caution: possible road debris detected ahead.',
    CONSTRUCTION_OBSTACLE: 'Caution: possible construction obstacle detected ahead.',
  },
  'kn-IN': {
    POTHOLE: 'ಎಚ್ಚರಿಕೆ: ಮುಂದೆ ರಸ್ತೆ ಗುಂಡಿ ಕಂಡುಬಂದಿರಬಹುದು.',
    OPEN_DRAIN: 'ಎಚ್ಚರಿಕೆ: ಮುಂದೆ ತೆರೆದ ಚರಂಡಿ ಕಂಡುಬಂದಿರಬಹುದು.',
    UNCOVERED_MANHOLE: 'ಎಚ್ಚರಿಕೆ: ಮುಂದೆ ಮುಚ್ಚಳವಿಲ್ಲದ ಮ್ಯಾನ್‌ಹೋಲ್ ಕಂಡುಬಂದಿರಬಹುದು.',
    BROKEN_FOOTPATH: 'ಎಚ್ಚರಿಕೆ: ಮುಂದೆ ಹಾನಿಯಾದ ಪಾದಚಾರಿ ಮಾರ್ಗ ಕಂಡುಬಂದಿರಬಹುದು.',
    ROAD_DEBRIS: 'ಎಚ್ಚರಿಕೆ: ಮುಂದೆ ರಸ್ತೆಯಲ್ಲಿ ಅಡಚಣೆ ಕಂಡುಬಂದಿರಬಹುದು.',
    CONSTRUCTION_OBSTACLE: 'ಎಚ್ಚರಿಕೆ: ಮುಂದೆ ಕಾಮಗಾರಿ ಅಡಚಣೆ ಕಂಡುಬಂದಿರಬಹುದು.',
  },
  'hi-IN': {
    POTHOLE: 'सावधान: आगे संभावित गड्ढा दिखाई दे रहा है।',
    OPEN_DRAIN: 'चेतावनी: आगे संभावित खुला नाला दिखाई दे रहा है।',
    UNCOVERED_MANHOLE: 'चेतावनी: आगे संभावित खुला मैनहोल दिखाई दे रहा है।',
    BROKEN_FOOTPATH: 'सावधान: आगे संभावित टूटा फुटपाथ दिखाई दे रहा है।',
    ROAD_DEBRIS: 'सावधान: आगे सड़क पर संभावित मलबा दिखाई दे रहा है।',
    CONSTRUCTION_OBSTACLE: 'सावधान: आगे निर्माण कार्य की संभावित बाधा दिखाई दे रही है।',
  },
};

export interface HazardVoiceWarning {
  readonly key: string;
  readonly text: string;
  readonly locale: SpeechLocale;
  readonly priority: SpeechPriority;
  readonly label: HazardLabel;
  readonly timestampMs: number;
}

export interface HazardWarningAdapterOptions {
  readonly cooldownMs?: number;
  readonly maxStaleMs?: number;
}

export class HazardWarningAdapter {
  private readonly cooldownMs: number;
  private readonly maxStaleMs: number;
  private readonly lastAnnouncedByClass = new Map<HazardLabel, number>();

  constructor(options: HazardWarningAdapterOptions = {}) {
    this.cooldownMs = options.cooldownMs ?? 5000;
    this.maxStaleMs = options.maxStaleMs ?? 1200;
  }

  public reset(): void {
    this.lastAnnouncedByClass.clear();
  }

  /**
   * Produces a prioritized spoken warning ONLY when:
   * - `validationStatus === 'VALIDATED'` (never activates on untrained models)
   * - the detection is valid and non-stale
   * - risk assessment is actionable (`MEDIUM` | `HIGH` | `CRITICAL`)
   * - class cooldown has elapsed
   */
  public buildWarning(
    hazard: HazardDetection,
    assessment: HazardRiskAssessment,
    validationStatus: HazardModelValidationStatus,
    locale: SpeechLocale,
    nowMs: number,
  ): HazardVoiceWarning | null {
    if (validationStatus !== 'VALIDATED') {
      return null;
    }
    if (hazard.validity !== 'VALID' || nowMs - hazard.timestampMs > this.maxStaleMs) {
      return null;
    }
    if (!assessment.isActionableForVoice) {
      return null;
    }

    const lastAt = this.lastAnnouncedByClass.get(hazard.label);
    if (lastAt !== undefined && nowMs - lastAt < this.cooldownMs) {
      return null;
    }

    this.lastAnnouncedByClass.set(hazard.label, nowMs);

    const priority: SpeechPriority =
      assessment.riskLevel === 'CRITICAL' || assessment.riskLevel === 'HIGH' ? 'high' : 'normal';

    const baseText = HAZARD_WARNING_TEMPLATES[locale][hazard.label];
    const text =
      hazard.isMetricCalibrated && hazard.calibratedDistanceMeters !== null
        ? `${baseText} (~${hazard.calibratedDistanceMeters.toFixed(1)} m)`
        : baseText;

    return {
      key: `hazard:${hazard.label}`,
      text,
      locale,
      priority,
      label: hazard.label,
      timestampMs: nowMs,
    };
  }
}
