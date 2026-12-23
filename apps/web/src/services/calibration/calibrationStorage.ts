import {
  CALIBRATION_SCHEMA_VERSION,
  type CalibrationProfile,
  type CalibrationSample,
} from './calibrationTypes';

export const CALIBRATION_STORAGE_KEY = 'visionaid.calibration.bundle.v1';

export interface StoredCalibrationBundle {
  readonly schemaVersion: typeof CALIBRATION_SCHEMA_VERSION;
  readonly savedAtIso: string;
  readonly profile: CalibrationProfile | null;
  readonly samples: readonly CalibrationSample[];
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function serializeCalibrationBundle(
  profile: CalibrationProfile | null,
  samples: readonly CalibrationSample[],
): string {
  const bundle: StoredCalibrationBundle = {
    schemaVersion: CALIBRATION_SCHEMA_VERSION,
    savedAtIso: new Date().toISOString(),
    profile,
    samples,
  };
  return JSON.stringify(bundle);
}

/**
 * Deserializes a versioned calibration bundle. Rejects corrupt JSON or
 * incompatible schema versions cleanly by returning `null`.
 */
export function deserializeCalibrationBundle(raw: string): StoredCalibrationBundle | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const candidate = parsed as Partial<StoredCalibrationBundle>;
    if (candidate.schemaVersion !== CALIBRATION_SCHEMA_VERSION) {
      return null;
    }
    if (!Array.isArray(candidate.samples)) {
      return null;
    }
    if (candidate.profile !== null && candidate.profile !== undefined) {
      if (candidate.profile.schemaVersion !== CALIBRATION_SCHEMA_VERSION) {
        return null;
      }
    }
    return {
      schemaVersion: CALIBRATION_SCHEMA_VERSION,
      savedAtIso: typeof candidate.savedAtIso === 'string' ? candidate.savedAtIso : '',
      profile: candidate.profile ?? null,
      samples: candidate.samples,
    };
  } catch {
    return null;
  }
}

export function saveCalibrationBundle(
  profile: CalibrationProfile | null,
  samples: readonly CalibrationSample[],
  storage: StorageAdapter | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CALIBRATION_STORAGE_KEY, serializeCalibrationBundle(profile, samples));
    return true;
  } catch {
    return false;
  }
}

export function loadCalibrationBundle(
  storage: StorageAdapter | null = getDefaultStorage(),
): StoredCalibrationBundle | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) return null;
    return deserializeCalibrationBundle(raw);
  } catch {
    return null;
  }
}

export function clearCalibrationBundle(storage: StorageAdapter | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(CALIBRATION_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors in restricted environments.
  }
}
