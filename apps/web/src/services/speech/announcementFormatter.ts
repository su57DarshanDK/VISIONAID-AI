import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import type { Detection } from '../detection/detectionTypes';
import {
  LANGUAGE_TO_LOCALE,
  PRIORITY_RANK,
  type AnnouncementRequest,
  type SpeechPriority,
} from './speechTypes';

const HIGH_SALIENCE_LABELS = new Set<string>([
  'person',
  'car',
  'bus',
  'truck',
  'motorcycle',
  'bicycle',
]);

const NORMAL_SALIENCE_LABELS = new Set<string>([
  'chair',
  'dining table',
  'bottle',
  'cup',
  'laptop',
  'cell phone',
  'backpack',
  'dog',
  'cat',
  'traffic light',
  'stop sign',
]);

/**
 * Draft object-label translations for Kannada (`kn-IN`) and Hindi (`hi-IN`).
 *
 * REVIEW NOTE: These templates are draft phrasing only and must be reviewed by
 * fluent Kannada and Hindi speakers before production or user-facing trials.
 * Unlisted COCO classes fall back to the original model label verbatim.
 */
const DRAFT_OBJECT_LABELS: Record<Exclude<SupportedLanguageCode, 'en'>, Record<string, string>> = {
  kn: {
    person: 'ವ್ಯಕ್ತಿ',
    bicycle: 'ಸೈಕಲ್',
    car: 'ಕಾರು',
    motorcycle: 'ಮೋಟಾರ್‌ಸೈಕಲ್',
    bus: 'ಬಸ್',
    truck: 'ಟ್ರಕ್',
    'traffic light': 'ಟ್ರಾಫಿಕ್ ಲೈಟ್',
    'stop sign': 'ಸ್ಟಾಪ್ ಚಿಹ್ನೆ',
    cat: 'ಬೆಕ್ಕು',
    dog: 'ನಾಯಿ',
    backpack: 'ಬ್ಯಾಕ್‌ಪ್ಯಾಕ್',
    bottle: 'ಬಾಟಲಿ',
    cup: 'ಕಪ್',
    chair: 'ಕುರ್ಚಿ',
    'dining table': 'ಮೇಜು',
    laptop: 'ಲ್ಯಾಪ್‌ಟಾಪ್',
    'cell phone': 'ಮೊಬೈಲ್ ಫೋನ್',
  },
  hi: {
    person: 'व्यक्ति',
    bicycle: 'साइकिल',
    car: 'कार',
    motorcycle: 'मोटरसाइकिल',
    bus: 'बस',
    truck: 'ट्रक',
    'traffic light': 'ट्रैफ़िक लाइट',
    'stop sign': 'स्टॉप साइन',
    cat: 'बिल्ली',
    dog: 'कुत्ता',
    backpack: 'बैग',
    bottle: 'बोतल',
    cup: 'कप',
    chair: 'कुर्सी',
    'dining table': 'मेज़',
    laptop: 'लैपटॉप',
    'cell phone': 'मोबाइल फ़ोन',
  },
};

/**
 * Determines announcement priority purely by object salience category.
 * Does NOT indicate distance, collision risk, or walking direction safety.
 */
export function getDetectionPriority(label: string): SpeechPriority {
  const normalized = label.trim().toLowerCase();
  if (HIGH_SALIENCE_LABELS.has(normalized)) {
    return 'high';
  }
  if (NORMAL_SALIENCE_LABELS.has(normalized)) {
    return 'normal';
  }
  return 'low';
}

export function getDisplayObjectLabel(label: string, language: SupportedLanguageCode): string {
  if (language === 'en') {
    return label;
  }
  const map = DRAFT_OBJECT_LABELS[language];
  return map[label.toLowerCase()] ?? label;
}

/**
 * Formats a neutral, factual detection phrase in the selected language.
 * Explicitly avoids claiming distance, collision risk, or safe walking paths.
 */
export function formatObjectPhrase(
  label: string,
  count: number,
  language: SupportedLanguageCode,
): string {
  const displayLabel = getDisplayObjectLabel(label, language);
  const safeCount = Math.max(1, Math.floor(count));

  if (language === 'kn') {
    return safeCount === 1 ? `${displayLabel} ಕಾಣಿಸಿದೆ` : `${safeCount} ${displayLabel} ಕಾಣಿಸಿವೆ`;
  }

  if (language === 'hi') {
    return safeCount === 1 ? `${displayLabel} दिखा` : `${safeCount} ${displayLabel} दिखे`;
  }

  return safeCount === 1 ? `${displayLabel} detected` : `${safeCount} ${displayLabel} detected`;
}

interface GroupedDetection {
  readonly classId: number;
  readonly label: string;
  count: number;
  maxConfidence: number;
  readonly priority: SpeechPriority;
}

/**
 * Groups high-confidence detections by class and produces concise, factual
 * `AnnouncementRequest` items sorted by priority then confidence.
 */
export function formatDetectionAnnouncements(
  detections: readonly Detection[],
  language: SupportedLanguageCode,
  confidenceThreshold: number,
  timestampMs: number = Date.now(),
): AnnouncementRequest[] {
  if (detections.length === 0) {
    return [];
  }

  const grouped = new Map<number, GroupedDetection>();

  for (const detection of detections) {
    if (!Number.isFinite(detection.confidence) || detection.confidence < confidenceThreshold) {
      continue;
    }

    const existing = grouped.get(detection.classId);
    if (existing) {
      existing.count += 1;
      if (detection.confidence > existing.maxConfidence) {
        existing.maxConfidence = detection.confidence;
      }
    } else {
      grouped.set(detection.classId, {
        classId: detection.classId,
        label: detection.label,
        count: 1,
        maxConfidence: detection.confidence,
        priority: getDetectionPriority(detection.label),
      });
    }
  }

  const locale = LANGUAGE_TO_LOCALE[language];
  const ordered = [...grouped.values()].sort((a, b) => {
    const priorityDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return b.maxConfidence - a.maxConfidence;
  });

  return ordered.map((item) => ({
    id: `ann-${item.classId}-${timestampMs}`,
    key: `class:${item.classId}`,
    text: formatObjectPhrase(item.label, item.count, language),
    locale,
    priority: item.priority,
    createdAtMs: timestampMs,
    classId: item.classId,
    label: item.label,
    confidence: item.maxConfidence,
  }));
}
