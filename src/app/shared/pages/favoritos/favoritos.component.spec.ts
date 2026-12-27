import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AnalyticsService } from '../../services/analytics.service';
import { PushAlertsService } from '../../services/push-alerts.service';
import { ToastService } from '../../services/toast.service';
import { WatchlistService } from '../../services/watchlist.service';
import { FavoritosComponent } from './favoritos.component';

describe('FavoritosComponent', () => {
  let fixture: ComponentFixture<FavoritosComponent>;
  let watchlist: WatchlistService;
  let toast: ToastService;
  let analytics: { track: jasmine.Spy };
  let pushSubscribed: ReturnType<typeof signal<boolean>>;
  let push: {
    configured: boolean;
    available: boolean;
    subscribed: ReturnType<typeof signal<boolean>>;
    refreshState: jasmine.Spy;
    subscribe: jasmine.Spy;
    unsubscribe: jasmine.Spy;
  };

  const movie = {
    cityId: '1',
    cityName: 'São Paulo',
    eventId: '10',
    urlKey: 'filme-teste',
    title: 'Filme Teste',
    posterUrl: '/poster.svg',
  };

  beforeEach(() => {
    localStorage.clear();
    pushSubscribed = signal(false);
    push = {
      configured: false,
      available: false,
      subscribed: pushSubscribed,
      refreshState: jasmine.createSpy('refreshState').and.resolveTo(),
      subscribe: jasmine
        .createSpy('subscribe')
        .and.callFake(async () => pushSubscribed.set(true)),
      unsubscribe: jasmine
        .createSpy('unsubscribe')
        .and.callFake(async () => pushSubscribed.set(false)),
    };
    analytics = { track: jasmine.createSpy('track') };

    TestBed.configureTestingModule({
      imports: [FavoritosComponent],
      providers: [
        provideRouter([]),
        { provide: PushAlertsService, useValue: push },
        { provide: AnalyticsService, useValue: analytics },
      ],
    });
    watchlist = TestBed.inject(WatchlistService);
    toast = TestBed.inject(ToastService);
  });

  function create(): void {
    fixture = TestBed.createComponent(FavoritosComponent);
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    localStorage.clear();
  });

  it('shows an empty state with a link to choose a city', () => {
    create();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Você ainda não salvou nenhum filme.');
    expect(
      fixture.nativeElement.querySelector('a[href="/"]')?.textContent
    ).toContain('Escolher cidade');
    expect(push.refreshState).not.toHaveBeenCalled();
  });

  it('lists saved movies with observed minimum price and removes them', () => {
    create();
    watchlist.toggle(movie);
    watchlist.recordMinPrice('1', '10', 32);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Filme Teste');
    expect(text).toContain('São Paulo');
    expect(text).toMatch(/Menor preço observado: R\$[\s\u00a0]?32,00/);
    const link = fixture.nativeElement.querySelector(
      'a[href="/filmes/1/sessoes/10/filme-teste"]'
    ) as HTMLAnchorElement;
    expect(link).toBeTruthy();

    const remove = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ).find((button) => (button as HTMLButtonElement).textContent?.includes('Remover')) as
      | HTMLButtonElement
      | undefined;
    remove!.click();
    fixture.detectChanges();

    expect(watchlist.count()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Você ainda não salvou');
    expect(toast.toasts().some((item) => item.message.includes('removido'))).toBeTrue();
    expect(analytics.track).toHaveBeenCalledWith('watchlist_toggled', {
      eventId: '10',
      added: false,
    });
  });

  it('reports unavailable push support when configured but unsupported', () => {
    push.configured = true;
    push.available = false;
    create();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Avisos quando o preço cair');
    expect(text).toContain('não estão disponíveis neste navegador');
    expect(push.refreshState).toHaveBeenCalled();
  });

  it('subscribes, unsubscribes and syncs push alerts', async () => {
    push.configured = true;
    push.available = true;
    create();

    const component = fixture.componentInstance as any;
    await component.togglePush();
    fixture.detectChanges();
    expect(push.subscribe).toHaveBeenCalled();
    expect(pushSubscribed()).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Desativar avisos de preço');
    expect(analytics.track).toHaveBeenCalledWith('push_alerts_toggled', {
      subscribed: true,
    });

    watchlist.toggle(movie);
    push.refreshState.calls.reset();
    fixture.detectChanges();
    await component.togglePush();
    fixture.detectChanges();
    expect(push.unsubscribe).toHaveBeenCalled();
    expect(pushSubscribed()).toBeFalse();
    expect(analytics.track).toHaveBeenCalledWith('push_alerts_toggled', {
      subscribed: false,
    });
    expect(toast.toasts().length).toBeGreaterThan(0);
  });
});
