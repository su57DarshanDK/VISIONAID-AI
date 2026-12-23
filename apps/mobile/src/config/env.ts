import type { LogLevel, SupportedLanguageCode } from '@visionaid/shared-contracts';

export interface MobileEnvironmentConfig {
  readonly environment: 'development' | 'staging' | 'production';
  readonly defaultLanguage: SupportedLanguageCode;
  readonly logLevel: LogLevel;
  readonly offlineOnlyMode: true;
}

export const ENV_CONFIG: MobileEnvironmentConfig = {
  environment: 'development',
  defaultLanguage: 'en',
  logLevel: 'info',
  offlineOnlyMode: true,
};
