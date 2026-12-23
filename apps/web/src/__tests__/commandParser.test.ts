import { describe, expect, it } from 'vitest';
import { parseVoiceCommand, resolveSupportedObjectTarget } from '../services/speech/commandParser';

describe('commandParser', () => {
  it('parses all initial English commands deterministically', () => {
    expect(parseVoiceCommand('What is in front of me?', 'en').intent).toBe('DESCRIBE_SCENE');
    expect(parseVoiceCommand('What can you see?', 'en').intent).toBe('DESCRIBE_SCENE');
    expect(parseVoiceCommand('Find a person.', 'en')).toMatchObject({
      intent: 'FIND_OBJECT',
      target: { classId: 0, label: 'person' },
    });
    expect(parseVoiceCommand('Find a car', 'en')).toMatchObject({
      intent: 'FIND_OBJECT',
      target: { classId: 2, label: 'car' },
    });
    expect(parseVoiceCommand('Find a chair', 'en')).toMatchObject({
      intent: 'FIND_OBJECT',
      target: { classId: 56, label: 'chair' },
    });
    expect(parseVoiceCommand('Repeat that.', 'en').intent).toBe('REPEAT_LAST');
    expect(parseVoiceCommand('Stop speaking', 'en').intent).toBe('STOP_SPEAKING');
    expect(parseVoiceCommand('Start assistance', 'en').intent).toBe('START_ASSISTANCE');
    expect(parseVoiceCommand('Stop assistance', 'en').intent).toBe('STOP_ASSISTANCE');
    expect(parseVoiceCommand('Confirm stop', 'en').intent).toBe('CONFIRM_STOP_ASSISTANCE');
    expect(parseVoiceCommand('Cancel search', 'en').intent).toBe('CANCEL_SEARCH');
  });

  it('supports Kannada and Hindi command definitions', () => {
    expect(parseVoiceCommand('ನನ್ನ ಮುಂದೆ ಏನಿದೆ?', 'kn').intent).toBe('DESCRIBE_SCENE');
    expect(parseVoiceCommand('ಕುರ್ಚಿ ಹುಡುಕಿ', 'kn')).toMatchObject({
      intent: 'FIND_OBJECT',
      target: { classId: 56, label: 'chair' },
    });
    expect(parseVoiceCommand('ಮಾತನಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಿ', 'kn').intent).toBe('STOP_SPEAKING');

    expect(parseVoiceCommand('मेरे सामने क्या है?', 'hi').intent).toBe('DESCRIBE_SCENE');
    expect(parseVoiceCommand('कुर्सी खोजो', 'hi')).toMatchObject({
      intent: 'FIND_OBJECT',
      target: { classId: 56, label: 'chair' },
    });
    expect(parseVoiceCommand('बोलना बंद करो', 'hi').intent).toBe('STOP_SPEAKING');
  });

  it('maps synonyms and refuses unsupported classes such as door', () => {
    expect(resolveSupportedObjectTarget('mobile phone', 'en')).toEqual({
      classId: 67,
      label: 'cell phone',
    });
    expect(resolveSupportedObjectTarget('table', 'en')).toEqual({
      classId: 60,
      label: 'dining table',
    });
    expect(resolveSupportedObjectTarget('door', 'en')).toBeUndefined();
    expect(parseVoiceCommand('Find a door', 'en').intent).toBe('UNKNOWN');
    expect(parseVoiceCommand('Tell me a joke', 'en').intent).toBe('UNKNOWN');
  });
});
