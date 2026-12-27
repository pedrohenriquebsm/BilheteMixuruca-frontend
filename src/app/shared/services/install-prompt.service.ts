import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { readStorage, writeStorage } from '../utils/storage';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISSED_KEY = 'bm:installDismissed';

@Injectable({ providedIn: 'root' })
export class InstallPromptService {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private readonly canInstallSig = signal(false);
  private readonly dismissedSig = signal(readStorage<boolean>(DISMISSED_KEY, false));
  private readonly standaloneSig = signal(this.detectStandalone());

  readonly canInstall = this.canInstallSig.asReadonly();
  readonly dismissed = this.dismissedSig.asReadonly();
  readonly standalone = this.standaloneSig.asReadonly();
  readonly showPrompt = computed(
    () => this.canInstallSig() && !this.dismissedSig() && !this.standaloneSig()
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    if (typeof window === 'undefined') {
      return;
    }

    const onBeforeInstall = (event: Event): void => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      this.canInstallSig.set(true);
    };
    const onInstalled = (): void => {
      this.deferredPrompt = null;
      this.canInstallSig.set(false);
      this.standaloneSig.set(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    destroyRef.onDestroy(() => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    });
  }

  async promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const promptEvent = this.deferredPrompt;
    if (!promptEvent) {
      return 'unavailable';
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      this.deferredPrompt = null;
      this.canInstallSig.set(false);
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  }

  dismiss(): void {
    this.deferredPrompt = null;
    this.canInstallSig.set(false);
    this.dismissedSig.set(true);
    writeStorage(DISMISSED_KEY, true);
  }

  private detectStandalone(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    try {
      const media = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
      const iosStandalone =
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      return media || iosStandalone;
    } catch {
      return false;
    }
  }
}
