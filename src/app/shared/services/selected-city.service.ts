import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { readStorage, writeStorage } from '../utils/storage';

export interface SelectedCity {
  id: string;
  name: string;
  uf: string;
  state: string;
  urlKey?: string;
  timeZone?: string | null;
}

const SELECTED_KEY = 'bm:selectedCity';
const RECENT_KEY = 'bm:recentCities';
const MAX_RECENT = 5;

function sanitizeCity(value: unknown): SelectedCity | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const candidate = value as Partial<SelectedCity>;
  if (
    typeof candidate.id !== 'string' ||
    !candidate.id ||
    typeof candidate.name !== 'string' ||
    !candidate.name
  ) {
    return null;
  }
  return {
    id: candidate.id,
    name: candidate.name,
    uf: typeof candidate.uf === 'string' ? candidate.uf : '',
    state: typeof candidate.state === 'string' ? candidate.state : '',
    urlKey: typeof candidate.urlKey === 'string' ? candidate.urlKey : undefined,
    timeZone: typeof candidate.timeZone === 'string' ? candidate.timeZone : null,
  };
}

function sanitizeCities(value: unknown): SelectedCity[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const result: SelectedCity[] = [];
  for (const entry of value) {
    const city = sanitizeCity(entry);
    if (!city || seen.has(city.id)) {
      continue;
    }
    seen.add(city.id);
    result.push(city);
    if (result.length >= MAX_RECENT) {
      break;
    }
  }
  return result;
}

@Injectable({ providedIn: 'root' })
export class SelectedCityService {
  private readonly selectedSig = signal<SelectedCity | null>(
    sanitizeCity(readStorage<unknown>(SELECTED_KEY, null))
  );
  private readonly recentSig = signal<SelectedCity[]>(
    sanitizeCities(readStorage<unknown>(RECENT_KEY, []))
  );

  readonly selected = this.selectedSig.asReadonly();
  readonly recent = this.recentSig.asReadonly();

  constructor() {
    const destroyRef = inject(DestroyRef);
    if (typeof window !== 'undefined') {
      const listener = (event: StorageEvent): void => {
        if (event.key === SELECTED_KEY) {
          this.selectedSig.set(sanitizeCity(readStorage<unknown>(SELECTED_KEY, null)));
        }
        if (event.key === RECENT_KEY) {
          this.recentSig.set(sanitizeCities(readStorage<unknown>(RECENT_KEY, [])));
        }
      };
      window.addEventListener('storage', listener);
      destroyRef.onDestroy(() => window.removeEventListener('storage', listener));
    }
  }

  select(city: SelectedCity): void {
    const clean = sanitizeCity(city);
    if (!clean) {
      return;
    }
    this.selectedSig.set(clean);
    writeStorage(SELECTED_KEY, clean);

    const recent = [
      clean,
      ...this.recentSig().filter((item) => item.id !== clean.id),
    ].slice(0, MAX_RECENT);
    this.recentSig.set(recent);
    writeStorage(RECENT_KEY, recent);
  }

  findByKey(idOrUrlKey: string | null | undefined): SelectedCity | null {
    const key = (idOrUrlKey ?? '').trim();
    if (!key) {
      return null;
    }
    const candidates = [this.selectedSig(), ...this.recentSig()].filter(
      (city): city is SelectedCity => city !== null
    );
    return (
      candidates.find((city) => city.id === key || city.urlKey === key) ?? null
    );
  }

  removeRecent(cityId: string): void {
    const recent = this.recentSig().filter((city) => city.id !== cityId);
    this.recentSig.set(recent);
    writeStorage(RECENT_KEY, recent);
  }
}
