import React from 'react';
import renderer, { act } from 'react-test-renderer';
import App from '../App';
import { ENV_CONFIG } from '../config/env';
import { AppError } from '../services/errors/AppError';
import { logger } from '../services/logging/logger';

describe('VISIONAID AI Mobile Phase 0 Smoke Tests', () => {
  it('renders the initial accessible VISIONAID AI home screen and navigates to subsystem status', () => {
    let tree!: renderer.ReactTestRenderer;

    act(() => {
      tree = renderer.create(<App />);
    });

    const jsonText = JSON.stringify(tree.toJSON());
    expect(jsonText).toContain('VISIONAID AI');
    expect(jsonText).toContain('English');
    expect(jsonText).toContain('Kannada');
    expect(jsonText).toContain('Hindi');
    expect(jsonText).toContain('Phase 0');

    const statusButton = tree.root.findByProps({
      accessibilityLabel: 'View subsystem readiness status',
    });

    act(() => {
      statusButton.props.onPress();
    });

    const statusJson = JSON.stringify(tree.toJSON());
    expect(statusJson).toContain('Subsystem Readiness');
    expect(statusJson).toContain('NOT IMPLEMENTED');
  });

  it('provides offline-first environment configuration and structured error/logging helpers', () => {
    expect(ENV_CONFIG.offlineOnlyMode).toBe(true);
    expect(ENV_CONFIG.defaultLanguage).toBe('en');

    const error = new AppError('UNIMPLEMENTED_PHASE_FEATURE', 'Camera is Phase 1+');
    expect(error.code).toBe('UNIMPLEMENTED_PHASE_FEATURE');
    expect(error.recoverable).toBe(true);

    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    logger.info('SmokeTest', 'Structured log check', { phase: 0 });
    expect(infoSpy).toHaveBeenCalledTimes(1);
    infoSpy.mockRestore();
  });
});
