import {
  isCacheFresh,
  readCache,
  readCacheAnyAge,
  readStorage,
  removeStorage,
  writeCache,
  writeStorage,
} from './storage';

describe('storage utils', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('lê e grava JSON com fallback seguro', () => {
    expect(readStorage('bm:missing', { fallback: true })).toEqual({ fallback: true });
    expect(writeStorage('bm:test', { a: 1 })).toBeTrue();
    expect(readStorage<{ a: number } | null>('bm:test', null)).toEqual({ a: 1 });
    removeStorage('bm:test');
    expect(readStorage('bm:test', null)).toBeNull();
  });

  it('retorna fallback quando o valor salvo é JSON inválido', () => {
    localStorage.setItem('bm:broken', '{invalido');
    expect(readStorage('bm:broken', 'fallback')).toBe('fallback');
  });

  it('respeita TTL em readCache e ignora idade em readCacheAnyAge', () => {
    const now = Date.now();
    writeCache('bm:cache:x', { value: 42 }, now);

    expect(isCacheFresh(now, 1000, now + 500)).toBeTrue();
    expect(isCacheFresh(now, 1000, now + 1001)).toBeFalse();
    expect(isCacheFresh(Number.NaN, 1000, now)).toBeFalse();

    expect(readCache<{ value: number }>('bm:cache:x', 1000)).toEqual({
      savedAt: now,
      data: { value: 42 },
    });
    expect(readCache<{ value: number }>('bm:cache:x', 0)).toBeNull();
    expect(readCacheAnyAge<{ value: number }>('bm:cache:x')).toEqual({
      savedAt: now,
      data: { value: 42 },
    });
  });

  it('ignora entradas de cache sem o formato esperado', () => {
    writeStorage('bm:cache:bad', { foo: 'bar' });
    expect(readCache('bm:cache:bad', 1000)).toBeNull();
    expect(readCacheAnyAge('bm:cache:bad')).toBeNull();
    expect(readCacheAnyAge('bm:cache:none')).toBeNull();
  });
});
