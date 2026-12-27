import { Injectable, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { WatchlistService } from './watchlist.service';

function urlBase64ToArrayBuffer(value: string): ArrayBuffer {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    view[i] = raw.charCodeAt(i);
  }
  return buffer;
}

@Injectable({ providedIn: 'root' })
export class PushAlertsService {
  private readonly watchlist = inject(WatchlistService);
  private readonly subscribedSig = signal(false);
  private readonly permissionSig = signal<NotificationPermission | 'unsupported'>(
    this.currentPermission()
  );

  readonly subscribed = this.subscribedSig.asReadonly();
  readonly permission = this.permissionSig.asReadonly();
  readonly configured = !!environment.VAPID_PUBLIC_KEY.trim();

  get isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof Notification !== 'undefined' &&
      'PushManager' in window
    );
  }

  get available(): boolean {
    return this.configured && this.isSupported;
  }

  async refreshState(): Promise<void> {
    this.permissionSig.set(this.currentPermission());
    if (!this.isSupported) {
      this.subscribedSig.set(false);
      return;
    }
    try {
      const registration = await navigator.serviceWorker.getRegistration('/push/');
      const subscription = await registration?.pushManager.getSubscription();
      this.subscribedSig.set(!!subscription);
    } catch {
      this.subscribedSig.set(false);
    }
  }

  async subscribe(): Promise<void> {
    if (!this.available) {
      throw new Error('Notificações não estão disponíveis neste dispositivo.');
    }

    const permission = await Notification.requestPermission();
    this.permissionSig.set(permission);
    if (permission !== 'granted') {
      throw new Error('Permissão de notificações negada.');
    }

    const registration = await navigator.serviceWorker.register('/push-worker.js', {
      scope: '/push/',
    });
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToArrayBuffer(environment.VAPID_PUBLIC_KEY.trim()),
      });
    }

    await this.sendSubscription(subscription);
    this.subscribedSig.set(true);
  }

  async unsubscribe(): Promise<void> {
    if (!this.isSupported) {
      this.subscribedSig.set(false);
      return;
    }
    const registration = await navigator.serviceWorker.getRegistration('/push/');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) {
      this.subscribedSig.set(false);
      return;
    }
    // Só marca como desativado depois que o servidor confirma a remoção; se a
    // comunicação falhar, a UI mantém o estado e permite tentar de novo.
    await this.request('DELETE', '/alerts/subscribe', {
      endpoint: subscription.endpoint,
    });
    await subscription.unsubscribe();
    this.subscribedSig.set(false);
  }

  /** Atualiza no servidor a lista de filmes monitorados. */
  async sync(): Promise<boolean> {
    if (!this.isSupported || !this.subscribedSig()) {
      return false;
    }
    try {
      const registration = await navigator.serviceWorker.getRegistration('/push/');
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) {
        this.subscribedSig.set(false);
        return false;
      }
      await this.sendSubscription(subscription);
      return true;
    } catch {
      return false;
    }
  }

  private async sendSubscription(subscription: PushSubscription): Promise<void> {
    const watchlist = this.watchlist.items().map((item) => ({
      cityId: item.cityId,
      eventId: item.eventId,
      urlKey: item.urlKey,
      cityName: item.cityName,
      title: item.title,
    }));
    await this.request('POST', '/alerts/subscribe', {
      subscription: subscription.toJSON(),
      watchlist,
    });
  }

  private async request(
    method: 'POST' | 'DELETE',
    path: string,
    body: unknown
  ): Promise<void> {
    const base = environment.BACKEND_URL.trim();
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error(`Falha ao comunicar com o serviço de alertas (${response.status}).`);
    }
  }

  private currentPermission(): NotificationPermission | 'unsupported' {
    if (typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  }
}
