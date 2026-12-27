import { ErrorHandler, Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AnalyticsService } from './analytics.service';
import { ConsentService } from './consent.service';

interface ParsedDsn {
  endpoint: string;
  publicKey: string;
}

function parseDsn(value: string): ParsedDsn | null {
  try {
    const url = new URL(value.trim());
    const segments = url.pathname.split('/').filter(Boolean);
    const projectId = segments.pop();
    if (!url.username || !projectId) {
      return null;
    }
    return {
      endpoint: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
      publicKey: url.username,
    };
  } catch {
    return null;
  }
}

@Injectable({
  providedIn: 'root',
})
export class AppErrorHandler implements ErrorHandler {
  private readonly analytics = inject(AnalyticsService);
  private readonly consent = inject(ConsentService);
  private sentryDisabled = !environment.SENTRY_DSN.trim();

  handleError(error: unknown): void {
    // Mantém o stack no console para depuração, mas envia só uma mensagem curta
    // e sem dados pessoais para o monitoramento (quando o usuário consentiu).
    console.error(error);
    const message = error instanceof Error ? error.message : String(error);
    this.analytics.track('client_error', {
      message: message.slice(0, 120),
    });
    this.reportToSentry(message);
  }

  /**
   * Envio opcional e mínimo ao Sentry via envelope HTTP, sem carregar SDK no
   * bundle e somente com consentimento de análise. Sem DSN configurado é no-op.
   */
  private reportToSentry(message: string): void {
    if (this.sentryDisabled || !this.consent.analyticsAllowed()) {
      return;
    }
    const dsn = parseDsn(environment.SENTRY_DSN);
    if (!dsn || typeof fetch !== 'function') {
      return;
    }

    try {
      const eventId = Math.random().toString(16).slice(2).padEnd(32, '0');
      const event = {
        event_id: eventId,
        timestamp: Math.floor(Date.now() / 1000),
        platform: 'javascript',
        level: 'error',
        release: 'bilhete-mixuruca',
        tags: { source: 'angular-error-handler' },
        exception: {
          values: [
            {
              type: message.slice(0, 120),
              value: message.slice(0, 120),
            },
          ],
        },
      };
      const envelope = [
        JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }),
        JSON.stringify({ type: 'event' }),
        JSON.stringify(event),
      ].join('\n');

      const url = `${dsn.endpoint}?sentry_key=${encodeURIComponent(dsn.publicKey)}`;
      void fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-sentry-envelope' },
        body: envelope,
        keepalive: true,
      }).catch(() => {
        // Monitoramento nunca deve quebrar a aplicação.
      });
    } catch {
      // ignore
    }
  }
}
