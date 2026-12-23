import type { AppErrorCode } from '@visionaid/shared-contracts';

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly recoverable: boolean;

  constructor(code: AppErrorCode, message: string, recoverable = true) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.recoverable = recoverable;
  }
}
