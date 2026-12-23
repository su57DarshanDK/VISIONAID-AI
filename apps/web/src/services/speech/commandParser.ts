import type { SupportedLanguageCode } from '@visionaid/shared-contracts';
import { COCO_LABELS } from '../detection/cocoLabels';
import { getDisplayObjectLabel } from './announcementFormatter';
import type { ParsedVoiceCommand, SearchTarget } from './voiceCommandTypes';

/**
 * Normalizes a voice transcript for deterministic keyword/phrase matching.
 */
function normalizeTranscript(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[?.!,।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ENGLISH_SYNONYMS: Record<string, string> = {
  'mobile phone': 'cell phone',
  phone: 'cell phone',
  smartphone: 'cell phone',
  table: 'dining table',
  bike: 'bicycle',
  motorbike: 'motorcycle',
  bag: 'backpack',
};

const ASSIST_ROAD_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['assist me with this road', 'check this road', 'assist road', 'help me on this road'],
  kn: ['ಈ ರಸ್ತೆಯಲ್ಲಿ ಸಹಾಯ ಮಾಡಿ', 'ರಸ್ತೆ ಪರಿಶೀಲಿಸಿ'],
  hi: ['इस रास्ते में मदद करो', 'रास्ता जांचो', 'इस सड़क पर मदद करो'],
};

const DESCRIBE_LEFT_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['what is on my left', 'anything on my left', 'check left', 'on my left'],
  kn: ['ನನ್ನ ಎಡಭಾಗದಲ್ಲಿ ಏನಿದೆ', 'ಎಡಭಾಗ ಪರಿಶೀಲಿಸಿ'],
  hi: ['मेरे बाईं ओर क्या है', 'बाएं क्या है'],
};

const DESCRIBE_RIGHT_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['what is on my right', 'anything on my right', 'check right', 'on my right'],
  kn: ['ನನ್ನ ಬಲಭಾಗದಲ್ಲಿ ಏನಿದೆ', 'ಬಲಭಾಗ ಪರಿಶೀಲಿಸಿ'],
  hi: ['मेरे दाईं ओर क्या है', 'दाएं क्या है'],
};

const CHECK_OBSTACLE_AHEAD_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['is there an obstacle ahead', 'obstacle ahead', 'anything ahead', 'is anything in front'],
  kn: ['ಮುಂದೆ ಏನಾದರೂ ಅಡಚಣೆ ಇದೆಯೇ', 'ಮುಂದೆ ಅಡಚಣೆ ಇದೆಯೇ'],
  hi: ['क्या आगे कोई बाधा है', 'आगे कोई रुकावट है'],
};

const READ_TEXT_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['read this text', 'read text', 'read this sign', 'read this'],
  kn: ['ಈ ಪಠ್ಯವನ್ನು ಓದಿ', 'ಪಠ್ಯ ಓದಿ'],
  hi: ['यह टेक्स्ट पढ़ो', 'लिखा हुआ पढ़ो'],
};

/**
 * Draft phrase tables for Kannada (`kn`) and Hindi (`hi`).
 *
 * REVIEW NOTE: Pending fluent native-speaker review before production trials.
 */
const DESCRIBE_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['what is in front of me', 'what can you see', 'what do you see', 'describe scene'],
  kn: ['ನನ್ನ ಮುಂದೆ ಏನಿದೆ', 'ನೀವು ಏನು ನೋಡಬಹುದು', 'ಏನು ಕಾಣುತ್ತಿದೆ'],
  hi: ['मेरे सामने क्या है', 'तुम क्या देख सकते हो', 'क्या दिख रहा है'],
};

const STOP_SPEAKING_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['stop speaking', 'be quiet', 'quiet', 'stop talking'],
  kn: ['ಮಾತನಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಿ', 'ಮೌನವಾಗಿರಿ'],
  hi: ['बोलना बंद करो', 'शांत हो जाओ', 'चुप हो जाओ'],
};

const REPEAT_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['repeat that', 'repeat', 'say that again', 'say again'],
  kn: ['ಮತ್ತೆ ಹೇಳಿ', 'ಪುನಃ ಹೇಳಿ'],
  hi: ['फिर से बोलो', 'दोहराओ', 'दुबारा बोलो'],
};

const START_ASSISTANCE_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: [
    'open the camera and assist me',
    'open camera and assist me',
    'start assistance',
    'begin assistance',
  ],
  kn: ['ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ ಮತ್ತು ಸಹಾಯ ಮಾಡಿ', 'ಸಹಾಯ ಪ್ರಾರಂಭಿಸಿ'],
  hi: ['कैमरा खोलो और मदद करो', 'सहायता शुरू करें', 'सहायता शुरू करो'],
};

const STOP_ASSISTANCE_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['stop assistance', 'end assistance'],
  kn: ['ಸಹಾಯ ನಿಲ್ಲಿಸಿ'],
  hi: ['सहायता रोकें', 'सहायता बंद करो'],
};

const CONFIRM_STOP_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['confirm stop', 'yes stop', 'confirm'],
  kn: ['ನಿಲ್ಲಿಸಲು ದೃಢೀಕರಿಸಿ', 'ಹೌದು ನಿಲ್ಲಿಸಿ'],
  hi: ['रोकने की पुष्टि करें', 'हाँ रोको', 'पुष्टि करें'],
};

const CANCEL_SEARCH_PHRASES: Record<SupportedLanguageCode, readonly string[]> = {
  en: ['cancel search', 'stop searching', 'clear search'],
  kn: ['ಹುಡುಕಾಟ ನಿಲ್ಲಿಸಿ', 'ಹುಡುಕಾಟ ರದ್ದುಮಾಡಿ'],
  hi: ['खोज रद्द करें', 'खोजना बंद करो'],
};

function matchesAny(text: string, phrases: readonly string[]): boolean {
  return phrases.some((phrase) => text === phrase || text.includes(phrase));
}

/**
 * Resolves a spoken object name to an actual supported COCO-80 class.
 * Never invents unsupported classes (e.g., `door` returns `undefined`).
 */
export function resolveSupportedObjectTarget(
  rawObjectPhrase: string,
  language: SupportedLanguageCode,
): SearchTarget | undefined {
  const cleaned = normalizeTranscript(rawObjectPhrase).replace(/^(a|an|the)\s+/, '');
  if (!cleaned) return undefined;

  const canonicalEnglish = ENGLISH_SYNONYMS[cleaned] ?? cleaned;

  for (let classId = 0; classId < COCO_LABELS.length; classId++) {
    const label = COCO_LABELS[classId];
    if (!label) continue;

    if (label.toLowerCase() === canonicalEnglish) {
      return { classId, label };
    }

    if (language !== 'en') {
      const localized = normalizeTranscript(getDisplayObjectLabel(label, language));
      if (localized && localized === cleaned) {
        return { classId, label };
      }
    }
  }

  return undefined;
}

function extractSearchPhrase(normalized: string, language: SupportedLanguageCode): string | null {
  if (language === 'en') {
    const match = normalized.match(/^(?:find|search for|look for|where is)\s+(.+)$/);
    return match?.[1] ?? null;
  }

  if (language === 'kn') {
    const match = normalized.match(/^(.+?)\s+(?:ಹುಡುಕಿ|ಎಲ್ಲಿ(?:ದೆ)?)$/);
    return match?.[1] ?? null;
  }

  const hiMatch = normalized.match(/^(.+?)\s+(?:खोजो|ढूंढो|ढूँढो|कहाँ है|कहा है)$/);
  return hiMatch?.[1] ?? null;
}

/**
 * Deterministically parses a spoken transcript into a structured voice command.
 * No external LLM or cloud service is used.
 */
export function parseVoiceCommand(
  rawTranscript: string,
  language: SupportedLanguageCode = 'en',
): ParsedVoiceCommand {
  const normalized = normalizeTranscript(rawTranscript);
  if (!normalized) {
    return { intent: 'UNKNOWN', rawTranscript };
  }

  if (matchesAny(normalized, STOP_SPEAKING_PHRASES[language])) {
    return { intent: 'STOP_SPEAKING', rawTranscript };
  }

  if (matchesAny(normalized, CANCEL_SEARCH_PHRASES[language])) {
    return { intent: 'CANCEL_SEARCH', rawTranscript };
  }

  if (matchesAny(normalized, CONFIRM_STOP_PHRASES[language])) {
    return { intent: 'CONFIRM_STOP_ASSISTANCE', rawTranscript };
  }

  if (matchesAny(normalized, STOP_ASSISTANCE_PHRASES[language])) {
    return { intent: 'STOP_ASSISTANCE', rawTranscript };
  }

  if (matchesAny(normalized, START_ASSISTANCE_PHRASES[language])) {
    return { intent: 'START_ASSISTANCE', rawTranscript };
  }

  if (matchesAny(normalized, ASSIST_ROAD_PHRASES[language])) {
    return { intent: 'ASSIST_ROAD', rawTranscript };
  }

  if (matchesAny(normalized, READ_TEXT_PHRASES[language])) {
    return { intent: 'READ_TEXT', rawTranscript };
  }

  if (matchesAny(normalized, DESCRIBE_LEFT_PHRASES[language])) {
    return { intent: 'DESCRIBE_LEFT', rawTranscript };
  }

  if (matchesAny(normalized, DESCRIBE_RIGHT_PHRASES[language])) {
    return { intent: 'DESCRIBE_RIGHT', rawTranscript };
  }

  if (matchesAny(normalized, CHECK_OBSTACLE_AHEAD_PHRASES[language])) {
    return { intent: 'CHECK_OBSTACLE_AHEAD', rawTranscript };
  }

  if (matchesAny(normalized, REPEAT_PHRASES[language])) {
    return { intent: 'REPEAT_LAST', rawTranscript };
  }

  if (matchesAny(normalized, DESCRIBE_PHRASES[language])) {
    return { intent: 'DESCRIBE_SCENE', rawTranscript };
  }

  const searchCandidate = extractSearchPhrase(normalized, language);
  if (searchCandidate) {
    const target = resolveSupportedObjectTarget(searchCandidate, language);
    if (target) {
      return { intent: 'FIND_OBJECT', rawTranscript, target };
    }
  }

  return { intent: 'UNKNOWN', rawTranscript };
}
