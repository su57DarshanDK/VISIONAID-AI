import type { LogEntry, LogLevel } from '@visionaid/shared-contracts';
import { ENV_CONFIG } from '../../config/env';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function shouldLog(level: LogLevel): boolean {
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[ENV_CONFIG.logLevel];
}

function createEntry(
  level: LogLevel,
  scope: string,
  message: string,
  context?: Record<string, string | number | boolean | null>,
): LogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message,
    ...(context ? { context } : {}),
  };
}

export const logger = {
  debug(
    scope: string,
    message: string,
    context?: Record<string, string | number | boolean | null>,
  ): void {
    if (!shouldLog('debug')) return;
    console.info(JSON.stringify(createEntry('debug', scope, message, context)));
  },
  info(
    scope: string,
    message: string,
    context?: Record<string, string | number | boolean | null>,
  ): void {
    if (!shouldLog('info')) return;
    console.info(JSON.stringify(createEntry('info', scope, message, context)));
  },
  warn(
    scope: string,
    message: string,
    context?: Record<string, string | number | boolean | null>,
  ): void {
    if (!shouldLog('warn')) return;
    console.warn(JSON.stringify(createEntry('warn', scope, message, context)));
  },
  error(
    scope: string,
    message: string,
    context?: Record<string, string | number | boolean | null>,
  ): void {
    if (!shouldLog('error')) return;
    console.error(JSON.stringify(createEntry('error', scope, message, context)));
  },
};
