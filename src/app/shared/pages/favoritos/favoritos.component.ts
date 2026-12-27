import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbService } from '../../services/breadcrumb.service';
import { PushAlertsService } from '../../services/push-alerts.service';
import { AnalyticsService } from '../../services/analytics.service';
import { SeoService } from '../../services/seo.service';
import { ToastService } from '../../services/toast.service';
import {
  WatchlistItem,
  WatchlistService,
} from '../../services/watchlist.service';
import { formatShortDateTime } from '../../utils/date-time.utils';
import { formatBrl, POSTER_PLACEHOLDER } from '../../utils/ingresso.utils';

@Component({
  selector: 'app-favoritos',
  imports: [RouterLink],
  template: `
    <div class="mx-auto flex max-w-5xl flex-col gap-6">
      <div class="flex flex-col gap-1.5">
        <span class="eyebrow">Sua lista</span>
        <h1 class="text-3xl font-extrabold tracking-tight text-base-content sm:text-4xl">
          Meus favoritos
        </h1>
        <p class="text-sm text-muted">
          Filmes salvos neste dispositivo. Os preços são de bilheteria/totem, sem taxa de serviço.
        </p>
      </div>

      @if (items().length === 0) {
        <div class="surface-panel flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span
            class="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              class="h-6 w-6"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path
                d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
              />
            </svg>
          </span>
          <p class="max-w-lg text-base font-medium text-base-content">
            Você ainda não salvou nenhum filme. Toque no coração na lista de filmes ou na página
            de sessões para acompanhar um filme aqui.
          </p>
          <a class="btn btn-primary btn-sm min-h-11 rounded-full" routerLink="/">
            Escolher cidade
          </a>
        </div>
      } @else {
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-5">
          @for (item of items(); track item.cityId + ':' + item.eventId) {
            <li class="flex">
              <article
                class="flex h-full w-full flex-col rounded-3xl border border-base-300/80 bg-base-100 p-3 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-soft"
              >
                <div class="overflow-hidden rounded-2xl bg-base-200">
                  <img
                    class="aspect-[2/3] w-full object-cover"
                    [src]="item.posterUrl || placeholder"
                    [alt]="'Pôster do filme ' + item.title"
                    loading="lazy"
                    (error)="onImageError($event)"
                  />
                </div>

                <div class="flex flex-1 flex-col gap-1 px-0.5 pt-3">
                  <h2 class="line-clamp-2 text-base font-bold leading-snug text-base-content">
                    {{ item.title }}
                  </h2>
                  <p class="text-sm text-muted">{{ item.cityName || 'Cidade' }}</p>
                  <p class="text-xs text-muted">Salvo em {{ addedLabel(item) }}</p>
                  @if (item.lastSeenMinPrice !== null) {
                    <p
                      class="mt-1.5 rounded-xl bg-success/10 px-2.5 py-2 text-sm font-semibold text-success"
                    >
                      Menor preço observado: {{ formatPrice(item.lastSeenMinPrice) }}
                    </p>
                  }

                  <div class="mt-auto flex items-center gap-1.5 pt-3">
                    <a
                      class="btn btn-primary btn-sm min-h-10 flex-1"
                      [routerLink]="[
                        '/filmes',
                        item.cityId,
                        'sessoes',
                        item.eventId,
                        item.urlKey || item.eventId,
                      ]"
                    >
                      Ver sessões
                    </a>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm min-h-10 rounded-full px-2.5"
                      [attr.aria-label]="'Remover ' + item.title + ' dos favoritos'"
                      (click)="remove(item)"
                    >
                      Remover
                    </button>
                  </div>
                </div>
              </article>
            </li>
          }
        </ul>
      }

      @if (pushAlerts.configured) {
        <section
          class="surface-panel flex flex-col gap-4 p-5 sm:p-6"
          aria-labelledby="push-alerts-title"
        >
          <div class="flex items-start gap-3">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 24 24"
                class="h-5 w-5"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M10.27 21a2 2 0 0 0 3.46 0" />
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              </svg>
            </span>
            <div class="flex flex-col gap-1">
              <h2 id="push-alerts-title" class="text-xl font-bold text-base-content">
                Avisos quando o preço cair
              </h2>
              @if (pushAlerts.available) {
                <p class="text-sm text-muted">
                  Receba uma notificação neste dispositivo quando encontrarmos um preço menor para
                  os filmes salvos. Você pode desativar quando quiser.
                </p>
              } @else {
                <p class="text-sm text-muted">
                  As notificações de preço não estão disponíveis neste navegador ou dispositivo.
                  Os favoritos e o preço observado continuam salvos apenas neste aparelho.
                </p>
              }
            </div>
          </div>

          @if (pushAlerts.available) {
            <div
              class="flex flex-col gap-3 border-t border-base-300/70 pt-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  class="btn btn-sm min-h-11 rounded-full"
                  [class.btn-primary]="!pushAlerts.subscribed()"
                  [class.btn-outline]="pushAlerts.subscribed()"
                  [disabled]="pushBusy()"
                  [attr.aria-pressed]="pushAlerts.subscribed()"
                  (click)="togglePush()"
                >
                  @if (pushBusy()) {
                    <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
                  }
                  {{
                    pushAlerts.subscribed()
                      ? 'Desativar avisos de preço'
                      : 'Ativar avisos de preço'
                  }}
                </button>
                <a class="link link-primary text-sm font-medium" routerLink="/privacidade">
                  Como tratamos seus dados
                </a>
              </div>
              @if (pushAlerts.subscribed()) {
                <p class="text-xs font-medium text-success" role="status">
                  Avisos ativados para este dispositivo e para os filmes salvos.
                </p>
              }
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class FavoritosComponent implements OnInit {
  protected readonly watchlist = inject(WatchlistService);
  protected readonly pushAlerts = inject(PushAlertsService);
  protected readonly items = this.watchlist.items;
  protected readonly placeholder = POSTER_PLACEHOLDER;
  protected readonly pushBusy = signal(false);

  private readonly seo = inject(SeoService);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly toast = inject(ToastService);
  private readonly analytics = inject(AnalyticsService);

  ngOnInit(): void {
    this.breadcrumbs.set([
      { label: 'Início', link: '/' },
      { label: 'Meus favoritos' },
    ]);
    this.seo.setPage({
      title: 'Meus favoritos',
      description: 'Filmes salvos para acompanhar preços de sessões de cinema.',
      url: '/favoritos',
      noindex: true,
    });
    if (this.pushAlerts.configured) {
      void this.pushAlerts.refreshState();
    }
  }

  protected addedLabel(item: WatchlistItem): string {
    return item.addedAt ? formatShortDateTime(item.addedAt) : '';
  }

  protected formatPrice(value: number): string {
    return formatBrl(value);
  }

  protected onImageError(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image && image.src !== POSTER_PLACEHOLDER) {
      image.src = POSTER_PLACEHOLDER;
    }
  }

  protected remove(item: WatchlistItem): void {
    this.watchlist.remove(item.cityId, item.eventId);
    this.analytics.track('watchlist_toggled', {
      eventId: item.eventId,
      added: false,
    });
    this.toast.info(`"${item.title}" removido dos favoritos.`);
    if (this.pushAlerts.subscribed()) {
      void this.pushAlerts.sync();
    }
  }

  protected async togglePush(): Promise<void> {
    if (this.pushBusy()) {
      return;
    }
    this.pushBusy.set(true);
    try {
      if (this.pushAlerts.subscribed()) {
        await this.pushAlerts.unsubscribe();
        this.toast.info('Avisos de preço desativados.');
        this.analytics.track('push_alerts_toggled', { subscribed: false });
      } else {
        await this.pushAlerts.subscribe();
        this.toast.success('Avisos de preço ativados.');
        this.analytics.track('push_alerts_toggled', { subscribed: true });
      }
    } catch (error: unknown) {
      this.toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível atualizar os avisos de preço.'
      );
    } finally {
      this.pushBusy.set(false);
    }
  }
}
