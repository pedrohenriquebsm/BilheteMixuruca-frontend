import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

export interface SharePayload {
  title: string;
  text?: string;
  url: string;
}

export type ShareOutcome = 'shared' | 'copied' | 'whatsapp' | 'cancelled' | 'failed';

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: string }).name === 'AbortError'
  );
}

@Injectable({ providedIn: 'root' })
export class ShareService {
  private readonly document = inject(DOCUMENT);

  async share(payload: SharePayload): Promise<ShareOutcome> {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: payload.title,
          text: payload.text ?? '',
          url: payload.url,
        });
        return 'shared';
      } catch (error) {
        if (isAbortError(error)) {
          return 'cancelled';
        }
        // segue para os fallbacks
      }
    }

    if (await this.copy(payload.url)) {
      return 'copied';
    }

    if (typeof window !== 'undefined') {
      const message = [payload.title, payload.text, payload.url]
        .filter((part): part is string => !!part && part.trim().length > 0)
        .join('\n');
      window.open(
        `https://wa.me/?text=${encodeURIComponent(message)}`,
        '_blank',
        'noopener,noreferrer'
      );
      return 'whatsapp';
    }

    return 'failed';
  }

  async copy(text: string): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // tenta o fallback legado
      }
    }

    try {
      const textarea = this.document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      this.document.body.appendChild(textarea);
      textarea.select();
      const ok = this.document.execCommand?.('copy') ?? false;
      textarea.remove();
      return ok;
    } catch {
      return false;
    }
  }

  whatsAppUrl(text: string): string {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }
}
