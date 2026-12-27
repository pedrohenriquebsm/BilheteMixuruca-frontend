import { Injectable, effect, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { ConsentService } from './consent.service';

interface PlausibleOptions {
  props?: Record<string, unknown>;
  u?: string;
}

type PlausibleFn = ((event: string, options?: PlausibleOptions) => void) & {
  q?: unknown[];
};

function getPlausible(): PlausibleFn | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const candidate = (window as unknown as { plausible?: unknown }).plausible;
  return typeof candidate === 'function' ? (candidate as PlausibleFn) : null;
}

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly consent = inject(ConsentService);
  private scriptLoaded = false;

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }
    effect(() => {
      if (this.consent.analyticsAllowed()) {
        this.initialize();
      }
    });
  }

  private hasConfig(): boolean {
    return !!environment.ANALYTICS_DOMAIN.trim();
  }

  private initialize(): void {
    if (this.scriptLoaded || !this.hasConfig() || typeof document === 'undefined') {
      return;
    }
    this.scriptLoaded = true;

    if (!getPlausible()) {
      const queuedFn = ((...args: unknown[]) => {
        const fn = getPlausible();
        if (!fn) {
          return;
        }
        fn.q = fn.q ?? [];
        fn.q.push(args);
      }) as PlausibleFn;
      (window as unknown as { plausible?: PlausibleFn }).plausible = queuedFn;
    }

    const script = document.createElement('script');
    script.defer = true;
    script.setAttribute('data-domain', environment.ANALYTICS_DOMAIN);
    script.src =
      environment.ANALYTICS_SCRIPT_SRC.trim() || 'https://plausible.io/js/script.js';
    document.head.appendChild(script);
  }

  /** Registra um evento apenas se o usuário consentiu e há backend configurado. */
  track(name: string, props?: Record<string, unknown>): void {
    if (!this.consent.analyticsAllowed() || !this.hasConfig()) {
      return;
    }
    this.initialize();
    const plausible = getPlausible();
    if (!plausible) {
      return;
    }
    plausible(name, props && Object.keys(props).length > 0 ? { props } : undefined);
  }

  trackPageView(pathWithQuery: string): void {
    if (!this.consent.analyticsAllowed() || !this.hasConfig()) {
      return;
    }
    this.initialize();
    getPlausible()?.('pageview', { u: pathWithQuery });
  }
}
