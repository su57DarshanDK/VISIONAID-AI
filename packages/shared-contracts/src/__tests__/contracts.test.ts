import { PHASE0_SUBSYSTEM_STATUS, PROJECT_METADATA, SUPPORTED_LANGUAGES } from '../index';

describe('shared-contracts', () => {
  it('defines English, Kannada, and Hindi as supported languages', () => {
    const codes = SUPPORTED_LANGUAGES.map((lang) => lang.code);
    expect(codes).toEqual(['en', 'kn', 'hi']);
  });

  it('identifies the current project phase as phase-0', () => {
    expect(PROJECT_METADATA.name).toBe('VISIONAID AI');
    expect(PROJECT_METADATA.phase).toBe('phase-0');
  });

  it('reports perception and speech subsystems as not-implemented in Phase 0', () => {
    const unimplemented = PHASE0_SUBSYSTEM_STATUS.filter(
      (item) => item.status === 'not-implemented',
    ).map((item) => item.id);

    expect(unimplemented).toEqual(['camera-pipeline', 'vision-ai', 'speech-engine']);
  });
});
