import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AnalyticsService } from './analytics.service';
import { ConsentService } from './consent.service';

describe('AnalyticsService', () => {
  const originalDomain = environment.ANALYTICS_DOMAIN;
  const originalSrc = environment.ANALYTICS_SCRIPT_SRC;

  beforeEach(() => {
    localStorage.clear();
    delete (window as unknown as { plausible?: unknown }).plausible;
    document
      .querySelectorAll('script[data-domain]')
      .forEach((script) => script.remove());
    environment.ANALYTICS_DOMAIN = 'analytics.example.test';
    environment.ANALYTICS_SCRIPT_SRC = 'https://analytics.example.test/js/script.js';
  });

  afterEach(() => {
    environment.ANALYTICS_DOMAIN = originalDomain;
    environment.ANALYTICS_SCRIPT_SRC = originalSrc;
    delete (window as unknown as { plausible?: unknown }).plausible;
    document
      .querySelectorAll('script[data-domain]')
      .forEach((script) => script.remove());
    localStorage.clear();
  });

  it('does nothing before consent and never injects the analytics script', () => {
    const analytics = TestBed.inject(AnalyticsService);
    analytics.track('movie_opened', { eventId: '1' });
    analytics.trackPageView('/filmes/1');

    expect(document.querySelector('script[data-domain]')).toBeNull();
    expect((window as unknown as { plausible?: unknown }).plausible).toBeUndefined();
  });

  it('loads the configured script only after opt-in and queues events', () => {
    const analytics = TestBed.inject(AnalyticsService);
    const consent = TestBed.inject(ConsentService);

    consent.setStatus('granted');
    analytics.track('filter_applied', { filter: 'day' });

    const script = document.querySelector<HTMLScriptElement>('script[data-domain]');
    expect(script).not.toBeNull();
    expect(script?.getAttribute('data-domain')).toBe('analytics.example.test');
    expect(script?.src).toBe('https://analytics.example.test/js/script.js');

    const queue = (window as unknown as { plausible: { q: unknown[][] } }).plausible.q;
    expect(queue.some((entry) => entry[0] === 'filter_applied')).toBeTrue();
  });

  it('stops tracking when consent is denied', () => {
    const analytics = TestBed.inject(AnalyticsService);
    const consent = TestBed.inject(ConsentService);
    consent.setStatus('granted');
    analytics.track('city_selected', { cityId: '1' });
    consent.setStatus('denied');
    analytics.track('movie_opened', { eventId: '2' });

    const queue = (window as unknown as { plausible: { q: unknown[][] } }).plausible.q;
    expect(queue.some((entry) => entry[0] === 'city_selected')).toBeTrue();
    expect(queue.some((entry) => entry[0] === 'movie_opened')).toBeFalse();
  });

  it('is a no-op when no analytics domain is configured', () => {
    environment.ANALYTICS_DOMAIN = '';
    const analytics = TestBed.inject(AnalyticsService);
    const consent = TestBed.inject(ConsentService);
    consent.setStatus('granted');
    analytics.track('city_selected', { cityId: '1' });
    expect(document.querySelector('script[data-domain]')).toBeNull();
  });
});
