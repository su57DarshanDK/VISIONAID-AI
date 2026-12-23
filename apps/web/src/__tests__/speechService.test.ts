import { describe, expect, it, vi } from 'vitest';
import { SpeechService } from '../services/speech/speechService';
import type {
  SpeechSynthesisLike,
  SpeechUtteranceLike,
  SpeechVoiceLike,
} from '../services/speech/speechTypes';
import type { DetectionResult } from '../services/detection/detectionTypes';

function createMockSynthesis(voices: readonly SpeechVoiceLike[] = []) {
  const spoken: SpeechUtteranceLike[] = [];
  const cancel = vi.fn();
  const speak = vi.fn((utterance: SpeechUtteranceLike) => {
    spoken.push(utterance);
  });

  const synthesis: SpeechSynthesisLike = {
    getVoices: vi.fn(() => voices),
    speak,
    cancel,
    onvoiceschanged: null,
  };

  const createUtterance = (text: string): SpeechUtteranceLike => ({
    text,
    lang: '',
    volume: 1,
    rate: 1,
    pitch: 1,
    voice: null,
    onstart: null,
    onend: null,
    onerror: null,
  });

  return { synthesis, spoken, speak, cancel, createUtterance };
}

function makeDetectionResult(
  detections: DetectionResult['detections'],
  timestampMs = 1000,
): DetectionResult {
  return {
    frameId: 1,
    timestampMs,
    frameWidth: 640,
    frameHeight: 480,
    detections,
    inferenceTimeMs: 50,
    totalTimeMs: 60,
    modelId: 'yolox-nano-coco-onnx',
  };
}

describe('SpeechService (mocked Web Speech API — NOT real audio/iPhone test)', () => {
  it('handles unavailable browser SpeechSynthesis API gracefully', () => {
    const service = new SpeechService({ synthesis: null });
    expect(service.isSupported()).toBe(false);
    expect(service.getSnapshot().state).toBe('UNAVAILABLE');
    expect(
      service.processDetectionResult(
        makeDetectionResult([
          {
            id: '1',
            classId: 0,
            label: 'person',
            confidence: 0.9,
            box: { x: 0, y: 0, width: 0.5, height: 0.5 },
          },
        ]),
      ),
    ).toBe(0);
  });

  it('selects voices for en-IN, kn-IN, and hi-IN and handles unavailable voices gracefully', () => {
    const voices: SpeechVoiceLike[] = [
      { name: 'Rishi', lang: 'en-IN' },
      { name: 'Lekha', lang: 'hi-IN' },
    ];
    const mock = createMockSynthesis(voices);
    const service = new SpeechService({
      synthesis: mock.synthesis,
      createUtterance: mock.createUtterance,
      initialLanguage: 'en',
    });

    expect(service.getSnapshot().activeLocale).toBe('en-IN');
    expect(service.getSnapshot().voiceAvailable).toBe(true);
    expect(service.getSnapshot().voiceName).toBe('Rishi');

    service.setLanguage('hi');
    expect(service.getSnapshot().activeLocale).toBe('hi-IN');
    expect(service.getSnapshot().voiceAvailable).toBe(true);
    expect(service.getSnapshot().voiceName).toBe('Lekha');

    service.setLanguage('kn');
    expect(service.getSnapshot().activeLocale).toBe('kn-IN');
    expect(service.getSnapshot().voiceAvailable).toBe(false);
    expect(service.getSnapshot().voiceName).toBeNull();
  });

  it('groups simultaneous new detections, plays sequentially without overlapping, and suppresses persistent objects', () => {
    let clock = 2000;
    const mock = createMockSynthesis([{ name: 'Rishi', lang: 'en-IN' }]);
    const service = new SpeechService({
      synthesis: mock.synthesis,
      createUtterance: mock.createUtterance,
      schedulerConfig: { confidenceThreshold: 0.5, cooldownMs: 4000, maxQueueSize: 3 },
      adapterConfig: { minGlobalIntervalMs: 1000, maxItemsPerMessage: 2 },
      initialVolume: 0.65,
      now: () => clock,
    });

    const firstQueued = service.processDetectionResult(
      makeDetectionResult([
        {
          id: '1',
          classId: 63,
          label: 'laptop',
          confidence: 0.85,
          box: { x: 0.1, y: 0.1, width: 0.3, height: 0.3 },
        },
        {
          id: '2',
          classId: 0,
          label: 'person',
          confidence: 0.9,
          box: { x: 0.2, y: 0.2, width: 0.3, height: 0.5 },
        },
      ]),
    );

    expect(firstQueued).toBe(1);
    expect(mock.speak).toHaveBeenCalledTimes(1);
    expect(mock.spoken[0]?.text).toBe('person detected, laptop detected');
    expect(mock.spoken[0]?.lang).toBe('en-IN');
    expect(mock.spoken[0]?.volume).toBeCloseTo(0.65);
    expect(service.getSnapshot().state).toBe('SPEAKING');

    // Persistent objects in next frame are suppressed
    clock = 2500;
    expect(
      service.processDetectionResult(
        makeDetectionResult([
          {
            id: '1',
            classId: 63,
            label: 'laptop',
            confidence: 0.86,
            box: { x: 0.1, y: 0.1, width: 0.3, height: 0.3 },
          },
          {
            id: '2',
            classId: 0,
            label: 'person',
            confidence: 0.91,
            box: { x: 0.2, y: 0.2, width: 0.3, height: 0.5 },
          },
        ]),
      ),
    ).toBe(0);

    // New chair appears while first utterance is still speaking -> queued, NOT overlapping
    clock = 3500;
    expect(
      service.processDetectionResult(
        makeDetectionResult([
          {
            id: '3',
            classId: 56,
            label: 'chair',
            confidence: 0.82,
            box: { x: 0.5, y: 0.5, width: 0.2, height: 0.2 },
          },
        ]),
      ),
    ).toBe(1);
    expect(mock.speak).toHaveBeenCalledTimes(1);

    // Completing the first utterance triggers the queued chair announcement
    mock.spoken[0]?.onend?.();
    expect(mock.speak).toHaveBeenCalledTimes(2);
    expect(mock.spoken[1]?.text).toBe('chair detected');

    mock.spoken[1]?.onend?.();
    expect(service.getSnapshot().state).toBe('IDLE');
  });

  it('respects voice warning toggle and isolates speech errors from the detection loop', () => {
    const mock = createMockSynthesis([{ name: 'Rishi', lang: 'en-IN' }]);
    const service = new SpeechService({
      synthesis: mock.synthesis,
      createUtterance: mock.createUtterance,
      now: () => 4000,
    });

    service.setEnabled(false);
    expect(
      service.processDetectionResult(
        makeDetectionResult([
          {
            id: '1',
            classId: 0,
            label: 'person',
            confidence: 0.9,
            box: { x: 0, y: 0, width: 0.4, height: 0.4 },
          },
        ]),
      ),
    ).toBe(0);
    expect(mock.speak).not.toHaveBeenCalled();

    service.setEnabled(true);
    mock.speak.mockImplementationOnce(() => {
      throw new Error('Synthetic browser TTS crash');
    });
    expect(() =>
      service.processDetectionResult(
        makeDetectionResult([
          {
            id: '1',
            classId: 0,
            label: 'person',
            confidence: 0.9,
            box: { x: 0, y: 0, width: 0.4, height: 0.4 },
          },
        ]),
      ),
    ).not.toThrow();
    expect(service.getSnapshot().state).toBe('ERROR');
  });

  it('cancels stale active speech and resets cooldowns when language changes', () => {
    let clock = 1000;
    const mock = createMockSynthesis([
      { name: 'Rishi', lang: 'en-IN' },
      { name: 'Lekha', lang: 'hi-IN' },
    ]);
    const service = new SpeechService({
      synthesis: mock.synthesis,
      createUtterance: mock.createUtterance,
      initialLanguage: 'en',
      schedulerConfig: { cooldownMs: 5000 },
      now: () => clock,
    });

    service.processDetectionResult(
      makeDetectionResult([
        {
          id: '1',
          classId: 0,
          label: 'person',
          confidence: 0.9,
          box: { x: 0, y: 0, width: 0.4, height: 0.4 },
        },
      ]),
    );
    expect(mock.speak).toHaveBeenCalledTimes(1);
    expect(mock.spoken[0]?.lang).toBe('en-IN');

    // Switch language immediately while English utterance is still active
    clock = 1500;
    service.setLanguage('hi');
    expect(mock.cancel).toHaveBeenCalledTimes(1);
    expect(service.getSnapshot().queueLength).toBe(0);
    expect(service.getSnapshot().state).toBe('IDLE');

    // Same object can immediately announce in Hindi without stale English cooldown
    const queued = service.processDetectionResult(
      makeDetectionResult([
        {
          id: '1',
          classId: 0,
          label: 'person',
          confidence: 0.9,
          box: { x: 0, y: 0, width: 0.4, height: 0.4 },
        },
      ]),
    );
    expect(queued).toBe(1);
    expect(mock.spoken[1]?.lang).toBe('hi-IN');
  });

  it('cancels active and pending speech on cancelAll and cleans up on dispose', () => {
    let clock = 5000;
    const mock = createMockSynthesis([{ name: 'Rishi', lang: 'en-IN' }]);
    const service = new SpeechService({
      synthesis: mock.synthesis,
      createUtterance: mock.createUtterance,
      adapterConfig: { minGlobalIntervalMs: 500 },
      now: () => clock,
    });

    service.processDetectionResult(
      makeDetectionResult([
        {
          id: '1',
          classId: 0,
          label: 'person',
          confidence: 0.9,
          box: { x: 0, y: 0, width: 0.4, height: 0.4 },
        },
      ]),
    );

    clock = 6000;
    service.processDetectionResult(
      makeDetectionResult([
        {
          id: '2',
          classId: 56,
          label: 'chair',
          confidence: 0.8,
          box: { x: 0.5, y: 0.5, width: 0.2, height: 0.2 },
        },
      ]),
    );

    expect(service.getSnapshot().state).toBe('SPEAKING');
    expect(service.getSnapshot().queueLength).toBe(1);

    service.cancelAll(true);
    expect(mock.cancel).toHaveBeenCalled();
    expect(service.getSnapshot().state).toBe('IDLE');
    expect(service.getSnapshot().queueLength).toBe(0);

    service.dispose();
    expect(mock.synthesis.onvoiceschanged).toBeNull();
  });
});
