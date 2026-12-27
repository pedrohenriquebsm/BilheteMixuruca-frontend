import { Injectable, signal } from '@angular/core';
import { readStorage, writeStorage } from '../utils/storage';

export type ThemePreference = 'light' | 'dark' | 'system';
export type EffectiveTheme = 'light' | 'dark';

const THEME_KEY = 'bm:theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private mediaQuery: MediaQueryList | null = null;

  private readonly preferenceSig = signal<ThemePreference>(this.readInitialPreference());
  readonly preference = this.preferenceSig.asReadonly();

  private readonly effectiveSig = signal<EffectiveTheme>('light');
  readonly effectiveMode = this.effectiveSig.asReadonly();

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      this.mediaQuery.addEventListener('change', this.handleSystemChange);
    }
    this.apply();
  }

  setPreference(preference: ThemePreference): void {
    this.preferenceSig.set(preference);
    writeStorage(THEME_KEY, preference);
    this.apply();
  }

  private readInitialPreference(): ThemePreference {
    const stored = readStorage<unknown>(THEME_KEY, 'system');
    return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
  }

  private resolveEffective(): EffectiveTheme {
    const preference = this.preferenceSig();
    if (preference === 'light' || preference === 'dark') {
      return preference;
    }
    return this.mediaQuery?.matches ? 'dark' : 'light';
  }

  private apply(): void {
    const mode = this.resolveEffective();
    this.effectiveSig.set(mode);
    if (typeof document === 'undefined') {
      return;
    }
    const root = document.documentElement;
    root.setAttribute('data-theme', mode);
    root.style.colorScheme = mode;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    themeMeta?.setAttribute('content', mode === 'dark' ? '#181520' : '#8e06e8');
  }

  private readonly handleSystemChange = (): void => {
    if (this.preferenceSig() === 'system') {
      this.apply();
    }
  };
}
