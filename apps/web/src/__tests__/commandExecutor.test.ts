import { describe, expect, it, vi } from 'vitest';
import {
  VoiceCommandExecutor,
  summarizeCurrentDetections,
} from '../services/speech/commandExecutor';
import { SpeechService } from '../services/speech/speechService';
import type { SpeechSynthesisLike, SpeechUtteranceLike } from '../services/speech/speechTypes';
import type { Detection } from '../services/detection/detectionTypes';

const BOX = { x: 0.1, y: 0.1, width: 0.3, height: 0.3 };

function createMockSpeech() {
  const spoken: SpeechUtteranceLike[] = [];
  const cancel = vi.fn();
  const synthesis: SpeechSynthesisLike = {
    getVoices: () => [{ name: 'Rishi', lang: 'en-IN' }],
    speak: (u) => {
      spoken.push(u);
      u.onstart?.();
      u.onend?.();
    },
    cancel,
    onvoiceschanged: null,
  };
  const speech = new SpeechService({
    synthesis,
    createUtterance: (text) => ({
      text,
      lang: '',
      volume: 1,
      rate: 1,
      pitch: 1,
      voice: null,
      onstart: null,
      onend: null,
      onerror: null,
    }),
    now: () => 1000,
  });
  return { speech, spoken, cancel };
}

describe('VoiceCommandExecutor', () => {
  it('summarizes detected objects factually, groups duplicates, and handles empty results', () => {
    const detections: Detection[] = [
      { id: '1', classId: 0, label: 'person', confidence: 0.8, box: BOX },
      { id: '2', classId: 0, label: 'person', confidence: 0.9, box: BOX },
      { id: '3', classId: 41, label: 'cup', confidence: 0.2, box: BOX }, // filtered
    ];

    expect(summarizeCurrentDetections(detections, 'en', 0.5)).toBe('2 person detected');
    expect(summarizeCurrentDetections([], 'en', 0.5)).toBe('No objects currently detected');
    expect(summarizeCurrentDetections([], 'hi', 0.5)).toBe('अभी कोई वस्तु नहीं दिख रही है');
  });

  it('activates object search, announces match with cooldown, and cancels search', () => {
    const { speech, spoken } = createMockSpeech();
    const executor = new VoiceCommandExecutor(speech);
    const onStart = vi.fn();
    const onStop = vi.fn();

    const startRes = executor.execute(
      {
        intent: 'FIND_OBJECT',
        rawTranscript: 'Find a chair',
        target: { classId: 56, label: 'chair' },
      },
      {
        language: 'en',
        latestDetections: [],
        onStartAssistance: onStart,
        onStopAssistance: onStop,
        nowMs: 1000,
      },
    );
    expect(startRes.activeSearchTarget).toEqual({ classId: 56, label: 'chair' });
    expect(spoken[0]?.text).toBe('Searching for chair');

    const chairDet: Detection[] = [
      { id: 'c1', classId: 56, label: 'chair', confidence: 0.88, box: BOX },
    ];
    expect(executor.notifyDetectionFrame(chairDet, 'en', 0.5, 2000)).toBe(true);
    expect(spoken[1]?.text).toBe('chair detected');
    // Suppressed during cooldown
    expect(executor.notifyDetectionFrame(chairDet, 'en', 0.5, 3000)).toBe(false);

    const cancelRes = executor.execute(
      { intent: 'CANCEL_SEARCH', rawTranscript: 'Cancel search' },
      {
        language: 'en',
        latestDetections: chairDet,
        onStartAssistance: onStart,
        onStopAssistance: onStop,
        nowMs: 4000,
      },
    );
    expect(cancelRes.activeSearchTarget).toBeNull();
  });

  it('requires explicit confirmation before stopping assistance via voice', () => {
    const { speech } = createMockSpeech();
    const executor = new VoiceCommandExecutor(speech);
    const onStart = vi.fn();
    const onStop = vi.fn();

    const firstStop = executor.execute(
      { intent: 'STOP_ASSISTANCE', rawTranscript: 'Stop assistance' },
      {
        language: 'en',
        latestDetections: [],
        onStartAssistance: onStart,
        onStopAssistance: onStop,
        nowMs: 1000,
      },
    );
    expect(firstStop.awaitingStopConfirmation).toBe(true);
    expect(onStop).not.toHaveBeenCalled();

    const confirmed = executor.execute(
      { intent: 'CONFIRM_STOP_ASSISTANCE', rawTranscript: 'Confirm stop' },
      {
        language: 'en',
        latestDetections: [],
        onStartAssistance: onStart,
        onStopAssistance: onStop,
        nowMs: 3000,
      },
    );
    expect(confirmed.awaitingStopConfirmation).toBe(false);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('supports repeat last and stop speaking commands', () => {
    const { speech, spoken, cancel } = createMockSpeech();
    const executor = new VoiceCommandExecutor(speech);
    const ctx = {
      language: 'en' as const,
      latestDetections: [{ id: '1', classId: 63, label: 'laptop', confidence: 0.9, box: BOX }],
      onStartAssistance: vi.fn(),
      onStopAssistance: vi.fn(),
      nowMs: 1000,
    };

    executor.execute({ intent: 'DESCRIBE_SCENE', rawTranscript: 'What can you see?' }, ctx);
    expect(spoken[0]?.text).toBe('laptop detected');

    executor.execute({ intent: 'REPEAT_LAST', rawTranscript: 'Repeat that' }, ctx);
    expect(spoken[1]?.text).toBe('laptop detected');

    executor.execute({ intent: 'STOP_SPEAKING', rawTranscript: 'Stop speaking' }, ctx);
    expect(cancel).toHaveBeenCalled();
  });
});
