/**
 * Wrapper de `localStorage` tolerante a falhas (modo privado, quota, JSON inválido).
 * Todas as chaves usam o prefixo `bm:` para não colidir com outros apps na origem.
 */
export const STORAGE_PREFIX = 'bm:';

export interface CachedValue<T> {
  savedAt: number;
  data: T;
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readStorage<T>(key: string, fallback: T): T {
  const storage = getStorage();
  if (!storage) {
    return fallback;
  }

  try {
    const raw = storage.getItem(key);
    if (raw === null) {
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorage(key: string, value: unknown): boolean {
  const storage = getStorage();
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key: string): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }

  try {
    storage.removeItem(key);
  } catch {
    // ignore
  }
}

export function isCacheFresh(savedAt: number, maxAgeMs: number, now = Date.now()): boolean {
  return (
    Number.isFinite(savedAt) &&
    Number.isFinite(now) &&
    Number.isFinite(maxAgeMs) &&
    maxAgeMs > 0 &&
    savedAt <= now &&
    now - savedAt <= maxAgeMs
  );
}

export function readCache<T>(key: string, maxAgeMs: number): CachedValue<T> | null {
  const entry = readStorage<CachedValue<T> | null>(key, null);
  if (!entry || typeof entry !== 'object' || !('savedAt' in entry) || !('data' in entry)) {
    return null;
  }
  if (!isCacheFresh(entry.savedAt, maxAgeMs)) {
    return null;
  }
  return entry;
}

/** Reads cached data ignoring TTL, e.g. for offline fallbacks. */
export function readCacheAnyAge<T>(key: string): CachedValue<T> | null {
  const entry = readStorage<CachedValue<T> | null>(key, null);
  if (!entry || typeof entry !== 'object' || !('savedAt' in entry) || !('data' in entry)) {
    return null;
  }
  return entry;
}

export function writeCache<T>(key: string, data: T, now = Date.now()): boolean {
  return writeStorage(key, { savedAt: now, data } satisfies CachedValue<T>);
}
