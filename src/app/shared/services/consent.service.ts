import { Injectable, computed, signal } from '@angular/core';
import { readStorage, writeStorage } from '../utils/storage';

export type ConsentStatus = 'granted' | 'denied' | 'undecided';

interface StoredConsent {
  status: 'granted' | 'denied';
  version: number;
  updatedAt: number;
}

const CONSENT_KEY = 'bm:consent';
const CONSENT_VERSION = 1;

@Injectable({ providedIn: 'root' })
export class ConsentService {
  private readonly statusSig = signal<ConsentStatus>(this.loadStatus());
  readonly status = this.statusSig.asReadonly();
  readonly decided = computed(() => this.statusSig() !== 'undecided');
  readonly analyticsAllowed = computed(() => this.statusSig() === 'granted');

  setStatus(status: 'granted' | 'denied'): void {
    const stored: StoredConsent = {
      status,
      version: CONSENT_VERSION,
      updatedAt: Date.now(),
    };
    writeStorage(CONSENT_KEY, stored);
    this.statusSig.set(status);
  }

  reset(): void {
    this.statusSig.set('undecided');
    writeStorage(CONSENT_KEY, null);
  }

  private loadStatus(): ConsentStatus {
    const stored = readStorage<Partial<StoredConsent> | null>(CONSENT_KEY, null);
    if (!stored || stored.version !== CONSENT_VERSION) {
      return 'undecided';
    }
    if (stored.status === 'granted' || stored.status === 'denied') {
      return stored.status;
    }
    return 'undecided';
  }
}
