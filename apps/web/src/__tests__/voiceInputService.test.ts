import { describe, expect, it, vi } from 'vitest';
import { VoiceInputService } from '../services/speech/voiceInputService';
import type {
  SpeechRecognitionConstructorLike,
  SpeechRecognitionLike,
} from '../services/speech/voiceCommandTypes';

function createMockRecognitionCtor() {
  let latest: SpeechRecognitionLike | null = null;
  const start = vi.fn();
  const stop = vi.fn();
  const abort = vi.fn();

  const Ctor = vi.fn(() => {
    const instance: SpeechRecognitionLike = {
      lang: '',
      continuous: false,
      interimResults: false,
      maxAlternatives: 1,
      onstart: null,
      onend: null,
      onresult: null,
      onerror: null,
      start,
      stop,
      abort,
    };
    latest = instance;
    return instance;
  }) as unknown as SpeechRecognitionConstructorLike;

  return { Ctor, getLatest: () => latest, start, stop, abort };
}

describe('VoiceInputService (mocked SpeechRecognition — NOT physical mic test)', () => {
  it('handles unsupported browsers gracefully', () => {
    const service = new VoiceInputService({ recognitionConstructor: null });
    expect(service.isSupported()).toBe(false);
    expect(service.getSnapshot().state).toBe('UNAVAILABLE');
    expect(service.startListening()).toBe(false);
  });

  it('starts listening, sets locale, emits transcripts, and cleans up on end/dispose', () => {
    const mock = createMockRecognitionCtor();
    const service = new VoiceInputService({
      recognitionConstructor: mock.Ctor,
      initialLanguage: 'hi',
    });

    const transcripts: string[] = [];
    service.onTranscript((t) => transcripts.push(t));

    expect(service.startListening()).toBe(true);
    const instance = mock.getLatest()!;
    expect(instance.lang).toBe('hi-IN');
    expect(instance.continuous).toBe(false);

    instance.onstart?.();
    expect(service.getSnapshot().state).toBe('LISTENING');

    instance.onresult?.({
      results: {
        length: 1,
        0: { 0: { transcript: 'कुर्सी खोजो' }, isFinal: true },
      },
    });
    expect(transcripts).toEqual(['कुर्सी खोजो']);
    expect(service.getSnapshot().lastTranscript).toBe('कुर्सी खोजो');

    service.dispose();
    expect(mock.abort).toHaveBeenCalledTimes(1);
    expect(service.getSnapshot().state).toBe('IDLE');
  });

  it('handles permission denied and recognition errors safely', () => {
    const mock = createMockRecognitionCtor();
    const service = new VoiceInputService({ recognitionConstructor: mock.Ctor });

    service.startListening();
    mock.getLatest()?.onerror?.({ error: 'not-allowed' });
    expect(service.getSnapshot().state).toBe('PERMISSION_DENIED');

    service.startListening();
    mock.getLatest()?.onerror?.({ error: 'network', message: 'Network down' });
    expect(service.getSnapshot().state).toBe('ERROR');
    expect(service.getSnapshot().lastError).toBe('Network down');
  });

  it('aborts active listening when language changes', () => {
    const mock = createMockRecognitionCtor();
    const service = new VoiceInputService({
      recognitionConstructor: mock.Ctor,
      initialLanguage: 'en',
    });

    service.startListening();
    mock.getLatest()?.onstart?.();
    service.setLanguage('kn');
    expect(mock.abort).toHaveBeenCalledTimes(1);
    expect(service.getSnapshot().activeLocale).toBe('kn-IN');
  });
});
