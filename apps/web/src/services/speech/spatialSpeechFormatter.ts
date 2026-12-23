import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import type { Detection } from '../detection/detectionTypes';
import type { SpatialResult } from '../spatial/spatialTypes';
import { getDisplayObjectLabel } from './announcementFormatter';
import { DEFAULT_SPEECH_CONFIDENCE_THRESHOLD } from './announcementScheduler';

export type HorizontalSector = 'left' | 'ahead' | 'right';

export function getDetectionSector(detection: Detection): HorizontalSector {
  const centerX = detection.box.x + detection.box.width / 2;
  if (centerX < 0.35) return 'left';
  if (centerX > 0.65) return 'right';
  return 'ahead';
}

function sectorPhrase(sector: HorizontalSector, language: SupportedLanguageCode): string {
  if (language === 'kn') {
    if (sector === 'left') return 'ನಿಮ್ಮ ಎಡಭಾಗದಲ್ಲಿ';
    if (sector === 'right') return 'ನಿಮ್ಮ ಬಲಭಾಗದಲ್ಲಿ';
    return 'ಮುಂದೆ';
  }
  if (language === 'hi') {
    if (sector === 'left') return 'आपके बाईं ओर';
    if (sector === 'right') return 'आपके दाईं ओर';
    return 'सामने';
  }
  if (sector === 'left') return 'on your left';
  if (sector === 'right') return 'on your right';
  return 'ahead';
}

/**
 * Formats directional, safety-bounded spoken guidance from actual detection
 * coordinates and optional spatial quality status.
 *
 * SAFETY RULES:
 * - Never invents metric distances.
 * - Never claims a path is clear or safe to walk.
 * - Never recommends turning or moving.
 * - Issues uncertainty warnings when camera/AI state is not reliable.
 */
export function formatDirectionalAssistance(
  detections: readonly Detection[],
  language: SupportedLanguageCode,
  options: {
    readonly sectorFilter?: HorizontalSector;
    readonly cameraActive: boolean;
    readonly detectionHealthy: boolean;
    readonly spatialResult?: SpatialResult | null;
    readonly confidenceThreshold?: number;
  },
): string {
  const threshold = options.confidenceThreshold ?? DEFAULT_SPEECH_CONFIDENCE_THRESHOLD;

  if (!options.cameraActive) {
    if (language === 'kn') return 'ಕ್ಯಾಮೆರಾ ಸಕ್ರಿಯವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಸಹಾಯ ಪ್ರಾರಂಭಿಸಿ.';
    if (language === 'hi') return 'कैमरा चालू नहीं है। कृपया सहायता शुरू करें।';
    return 'The camera is not active. Please start assistance.';
  }

  if (!options.detectionHealthy) {
    if (language === 'kn') {
      return 'ನಾನು ದಾರಿಯನ್ನು ವಿಶ್ವಾಸದಿಂದ ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಲ್ಲಿರಿ ಮತ್ತು ಪರಿಶೀಲಿಸಿ.';
    }
    if (language === 'hi') {
      return 'मैं रास्ते का भरोसेमंद आकलन नहीं कर पा रहा हूँ। कृपया रुकें और जांचें।';
    }
    return 'I cannot confidently assess the path. Please stop and check.';
  }

  const valid = detections
    .filter((d) => d.confidence >= threshold)
    .sort((a, b) => b.confidence - a.confidence);

  const matching = options.sectorFilter
    ? valid.filter((d) => getDetectionSector(d) === options.sectorFilter)
    : valid;

  if (matching.length === 0) {
    if (options.sectorFilter === 'left') {
      return language === 'kn'
        ? 'ಎಡಭಾಗದಲ್ಲಿ ಯಾವುದೇ ವಸ್ತು ಗುರುತಿಸಲಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಎಚ್ಚರಿಕೆಯಿಂದ ಪರಿಶೀಲಿಸಿ.'
        : language === 'hi'
          ? 'बाईं ओर कोई वस्तु नहीं दिखी। कृपया सावधानी से जांचें।'
          : 'No objects detected on your left. Please check carefully.';
    }
    if (options.sectorFilter === 'right') {
      return language === 'kn'
        ? 'ಬಲಭಾಗದಲ್ಲಿ ಯಾವುದೇ ವಸ್ತು ಗುರುತಿಸಲಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಎಚ್ಚರಿಕೆಯಿಂದ ಪರಿಶೀಲಿಸಿ.'
        : language === 'hi'
          ? 'दाईं ओर कोई वस्तु नहीं दिखी। कृपया सावधानी से जांचें।'
          : 'No objects detected on your right. Please check carefully.';
    }
    if (options.sectorFilter === 'ahead') {
      return language === 'kn'
        ? 'ಮುಂದೆ ಯಾವುದೇ ವಸ್ತು ಗುರುತಿಸಲಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಎಚ್ಚರಿಕೆಯಿಂದ ಪರಿಶೀಲಿಸಿ.'
        : language === 'hi'
          ? 'सामने कोई वस्तु नहीं दिखी। कृपया सावधानी से जांचें।'
          : 'No obstacles detected ahead, but please check carefully.';
    }
    return language === 'kn'
      ? 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ವಸ್ತುಗಳು ಕಾಣಿಸುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಎಚ್ಚರಿಕೆಯಿಂದ ಪರಿಶೀಲಿಸಿ.'
      : language === 'hi'
        ? 'अभी कोई वस्तु नहीं दिख रही है। कृपया सावधानी से जांचें।'
        : 'No objects currently detected. Please check carefully.';
  }

  const top = matching[0];
  if (!top) {
    return language === 'kn'
      ? 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ವಸ್ತುಗಳು ಕಾಣಿಸುತ್ತಿಲ್ಲ.'
      : language === 'hi'
        ? 'अभी कोई वस्तु नहीं दिख रही है।'
        : 'No objects currently detected.';
  }
  const label = getDisplayObjectLabel(top.label, language);
  const sector = getDetectionSector(top);
  const where = sectorPhrase(sector, language);

  const spatialEstimate = options.spatialResult?.estimates.find((e) => e.detectionId === top.id);
  const lowSpatialQuality =
    spatialEstimate &&
    (spatialEstimate.qualityStatus === 'LOW_CONFIDENCE' ||
      spatialEstimate.qualityStatus === 'INSUFFICIENT_SAMPLES' ||
      spatialEstimate.qualityStatus === 'STALE');

  if (language === 'kn') {
    return lowSpatialQuality
      ? `${where} ${label} ಕಾಣಿಸಿದೆ, ಆದರೆ ಸ್ಪಷ್ಟತೆ ಕಡಿಮೆ ಇದೆ.`
      : `${where} ${label} ಕಾಣಿಸಿದೆ.`;
  }
  if (language === 'hi') {
    return lowSpatialQuality
      ? `${where} ${label} दिख रहा है, लेकिन स्पष्टता कम है।`
      : `${where} ${label} दिख रहा है।`;
  }

  if (lowSpatialQuality) {
    return `A possible ${label} is visible ${where}, but spatial confidence is low.`;
  }
  return `A ${label} is visible ${where}.`;
}
