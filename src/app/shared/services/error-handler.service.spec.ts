import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';

import { AnalyticsService } from './analytics.service';
import { ConsentService } from './consent.service';
import { AppErrorHandler } from './error-handler.service';

describe('AppErrorHandler', () => {
  const originalDsn = environment.SENTRY_DSN;
  let analyticsTrack: jasmine.Spy;
  let allowed = false;

  beforeEach(() => {
    environment.SENTRY_DSN = '';
    allowed = false;
    analyticsTrack = jasmine.createSpy('track');
    spyOn(console, 'error');
    spyOn(window, 'fetch').and.resolveTo(new Response('{}'));
    TestBed.configureTestingModule({
      providers: [
        { provide: AnalyticsService, useValue: { track: analyticsTrack } },
        {
          provide: ConsentService,
          useValue: { analyticsAllowed: () => allowed },
        },
        AppErrorHandler,
      ],
    });
  });

  afterEach(() => {
    environment.SENTRY_DSN = originalDsn;
    window.fetch = originalFetch;
  });

  const originalFetch = window.fetch;

  it('logs, tracks a sanitized message and does not call Sentry without DSN', () => {
    const handler = TestBed.inject(AppErrorHandler);
    handler.handleError(new Error('Falha '.repeat(40)));

    expect(console.error).toHaveBeenCalled();
    expect(analyticsTrack).toHaveBeenCalled();
    const [name, props] = analyticsTrack.calls.mostRecent().args as [
      string,
      { message: string },
    ];
    expect(name).toBe('client_error');
    expect(props.message.length).toBeLessThanOrEqual(120);
    expect(window.fetch).not.toHaveBeenCalled();
  });

  it('sends a minimal Sentry envelope only when configured and consent is granted', async () => {
    environment.SENTRY_DSN = 'https://public-key@errors.example.test/42';
    const handler = TestBed.inject(AppErrorHandler);

    handler.handleError(new Error('Erro sem consentimento'));
    expect(window.fetch).not.toHaveBeenCalled();

    allowed = true;
    handler.handleError(new Error('Erro permitido'));
    expect(window.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = (window.fetch as jasmine.Spy).calls
      .mostRecent()
      .args as [string, RequestInit];
    expect(url).toContain(
      'https://errors.example.test/api/42/envelope/?sentry_key=public-key'
    );
    expect(init.method).toBe('POST');
    expect(String(init.body)).toContain('Erro permitido');
    expect(String(init.body)).not.toContain('sem consentimento');
  });

  it('ignores malformed DSN and still tracks the error', () => {
    environment.SENTRY_DSN = 'not-a-url';
    allowed = true;
    const handler = TestBed.inject(AppErrorHandler);
    handler.handleError('texto simples');

    expect(analyticsTrack).toHaveBeenCalledWith('client_error', {
      message: 'texto simples',
    });
    expect(window.fetch).not.toHaveBeenCalled();
  });
});
