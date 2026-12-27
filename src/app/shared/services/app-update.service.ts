import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { AnalyticsService } from './analytics.service';

@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly analytics = inject(AnalyticsService);
  private readonly updateAvailableSig = signal(false);
  private started = false;
  private reloaded = false;

  readonly updateAvailable = this.updateAvailableSig.asReadonly();

  start(): void {
    if (this.started || !this.swUpdate?.isEnabled) {
      return;
    }
    this.started = true;
    this.swUpdate.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this.updateAvailableSig.set(true);
      }
    });
    this.swUpdate.unrecoverable.subscribe(() => {
      this.reloadOnce();
    });
  }

  async applyUpdate(): Promise<void> {
    try {
      await this.swUpdate?.activateUpdate();
    } catch {
      // mesmo em falha, recarregar costuma buscar a versão nova
    }
    this.analytics.track('update_reloaded', { source: 'prompt' });
    if (typeof document !== 'undefined') {
      document.location.reload();
    }
  }

  dismiss(): void {
    this.updateAvailableSig.set(false);
  }

  private reloadOnce(): void {
    if (this.reloaded || typeof document === 'undefined') {
      return;
    }
    this.reloaded = true;
    this.analytics.track('update_reloaded', { source: 'unrecoverable' });
    document.location.reload();
  }
}
