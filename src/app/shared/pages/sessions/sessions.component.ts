import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { catchError, finalize, firstValueFrom, from, mergeMap, of, tap } from 'rxjs';
import { DateCardComponent } from '../../_components/date-card/date-card.component';
import { MovieSessionsComponent } from '../../_components/movie-sessions/movie-sessions.component';
import { SessionDayView, SessionViewModel } from '../../interfaces/sessionsPayload.interface';
import { mapSessions } from '../../mappers/session.mapper';
import { SessionService } from '../../services/session.service';
import { TicketPriceService } from '../../services/ticket-price.service';
import {
  formatUrlKeyAsTitle,
  isTimeFilterActive,
  matchesTimeFilter,
  TicketSelection,
  TimeFilterMode,
} from '../../utils/ingresso.utils';

const PAGE_SIZE = 100;
const PRICE_BATCH_SIZE = 8;
const FLUSH_EVERY = 20;

@Component({
  selector: 'app-sessions',
  imports: [MovieSessionsComponent, DateCardComponent],
  templateUrl: './sessions.component.html',
  styleUrl: './sessions.component.css',
})
export class SessionsComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly sessionService = inject(SessionService);
  private readonly ticketPriceService = inject(TicketPriceService);
  private readonly destroyRef = inject(DestroyRef);

  nomeFilme = signal('');
  dias = signal<SessionDayView[]>([]);
  todasSessoes = signal<SessionViewModel[]>([]);
  loading = signal(true);
  loadingPrices = signal(false);
  priceProgress = signal({ done: 0, total: 0 });
  error = signal<string | null>(null);
  selectedDayKey = signal<string | null>(null);
  selectedTheaterId = signal<string | null>(null);
  timeFilterMode = signal<TimeFilterMode>('none');
  timeStart = signal('');
  timeEnd = signal('');
  visibleCount = signal(PAGE_SIZE);
  readonly skeletons = Array.from({ length: 8 });

  private candidateIds = signal<Set<string>>(new Set());
  private priceLoadToken = 0;

  readonly theaters = computed(() => {
    const map = new Map<string, string>();
    for (const session of this.todasSessoes()) {
      if (!map.has(session.theaterId)) {
        map.set(session.theaterId, session.theaterName);
      }
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  readonly minPriceByDay = computed(() => {
    const result = new Map<string, number>();

    for (const session of this.todasSessoes()) {
      if (!session.enabled) {
        continue;
      }
      const price = session.fullPrice ?? session.fromPrice;
      if (price === null) {
        continue;
      }
      const current = result.get(session.dateKey);
      if (current === undefined || price < current) {
        result.set(session.dateKey, price);
      }
    }

    return result;
  });

  readonly dateCards = computed(() => {
    const minPrices = this.minPriceByDay();

    return [...this.dias()].sort((a, b) => {
      const priceA = minPrices.get(a.key);
      const priceB = minPrices.get(b.key);

      if (priceA === undefined && priceB === undefined) {
        return a.key.localeCompare(b.key);
      }
      if (priceA === undefined) {
        return 1;
      }
      if (priceB === undefined) {
        return -1;
      }
      return priceA - priceB;
    });
  });

  readonly hasTimeFilter = computed(() =>
    isTimeFilterActive(this.timeFilterMode(), this.timeStart(), this.timeEnd())
  );

  /**
   * Sem filtros, a lista padrão mostra:
   * - as sessões candidatas (menor preço por cinema/dia);
   * - sessões esgotadas;
   * - sessões cujo preço já foi carregado por algum filtro.
   *
   * Com filtro de dia, cinema e/ou horário, mostra todas as sessões do recorte.
   */
  readonly displayPool = computed(() => {
    const dayKey = this.selectedDayKey();
    const theaterId = this.selectedTheaterId();
    const timeActive = this.hasTimeFilter();
    const timeMode = this.timeFilterMode();
    const timeStart = this.timeStart();
    const timeEnd = this.timeEnd();

    if (!dayKey && !theaterId && !timeActive) {
      const candidates = this.candidateIds();
      return this.todasSessoes().filter(
        (session) => candidates.has(session.id) || !session.enabled || session.priceLoaded
      );
    }

    return this.todasSessoes().filter(
      (session) =>
        (!dayKey || session.dateKey === dayKey) &&
        (!theaterId || session.theaterId === theaterId) &&
        (!timeActive || matchesTimeFilter(session.time, timeMode, timeStart, timeEnd))
    );
  });

  readonly filteredSessions = computed(() => [...this.displayPool()].sort(compareSessions));

  readonly visibleSessions = computed(() =>
    this.filteredSessions().slice(0, this.visibleCount())
  );

  readonly hasMore = computed(() => this.filteredSessions().length > this.visibleCount());

  readonly hasFilters = computed(
    () =>
      this.selectedDayKey() !== null ||
      this.selectedTheaterId() !== null ||
      this.hasTimeFilter()
  );

  readonly totalSessions = computed(() => this.filteredSessions().length);

  ngOnInit() {
    void this.load();
  }

  async load() {
    this.loading.set(true);
    this.error.set(null);
    this.dias.set([]);
    this.todasSessoes.set([]);
    this.candidateIds.set(new Set());
    this.selectedDayKey.set(null);
    this.selectedTheaterId.set(null);
    this.timeFilterMode.set('none');
    this.timeStart.set('');
    this.timeEnd.set('');
    this.visibleCount.set(PAGE_SIZE);
    this.priceProgress.set({ done: 0, total: 0 });
    this.loadingPrices.set(false);

    const idCity = this.route.snapshot.paramMap.get('idCity');
    const idMovie = this.route.snapshot.paramMap.get('idMovie');
    const urlMovie = this.route.snapshot.paramMap.get('urlMovie');

    this.nomeFilme.set(formatUrlKeyAsTitle(urlMovie));

    if (!idCity || !idMovie) {
      this.error.set('Cidade ou filme não informado.');
      this.loading.set(false);
      return;
    }

    try {
      const [days, event] = await Promise.all([
        firstValueFrom(this.sessionService.getAllSessions(idCity, idMovie)),
        firstValueFrom(
          this.sessionService.getEvent(idMovie, urlMovie).pipe(catchError(() => of(null)))
        ),
      ]);

      if (event?.title) {
        this.nomeFilme.set(event.title.trim());
      }

      const mapped = mapSessions(days);
      this.dias.set(mapped.days);
      this.todasSessoes.set(mapped.sessions);
      this.loading.set(false);

      const candidates = this.pickCandidates(mapped.sessions);
      this.candidateIds.set(new Set(candidates.map((session) => session.id)));
      this.loadPrices(candidates);
    } catch (error: unknown) {
      this.error.set(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar as sessões deste filme.'
      );
      this.loading.set(false);
    }
  }

  minPriceForDay(dayKey: string): number | null {
    return this.minPriceByDay().get(dayKey) ?? null;
  }

  onClickData(dayKey: string | null) {
    this.selectedDayKey.set(dayKey);
    this.visibleCount.set(PAGE_SIZE);
    this.loadPricesForCurrentFilter();
  }

  onTheaterChange(event: Event) {
    const value = (event.target as HTMLSelectElement | null)?.value ?? '';
    this.selectedTheaterId.set(value || null);
    this.visibleCount.set(PAGE_SIZE);
    this.loadPricesForCurrentFilter();
  }

  onTimeFilterModeChange(event: Event) {
    const value = ((event.target as HTMLSelectElement | null)?.value ??
      'none') as TimeFilterMode;
    this.timeFilterMode.set(value);
    if (value === 'none') {
      this.timeStart.set('');
      this.timeEnd.set('');
    } else if (value !== 'between') {
      this.timeEnd.set('');
    }
    this.visibleCount.set(PAGE_SIZE);
    this.loadPricesForCurrentFilter();
  }

  onTimeStartChange(event: Event) {
    this.timeStart.set((event.target as HTMLInputElement | null)?.value ?? '');
    this.visibleCount.set(PAGE_SIZE);
    this.loadPricesForCurrentFilter();
  }

  onTimeEndChange(event: Event) {
    this.timeEnd.set((event.target as HTMLInputElement | null)?.value ?? '');
    this.visibleCount.set(PAGE_SIZE);
    this.loadPricesForCurrentFilter();
  }

  resetFilters() {
    this.selectedDayKey.set(null);
    this.selectedTheaterId.set(null);
    this.timeFilterMode.set('none');
    this.timeStart.set('');
    this.timeEnd.set('');
    this.visibleCount.set(PAGE_SIZE);
    this.loadPricesForCurrentFilter();
  }

  loadMore() {
    this.visibleCount.update((count) => count + PAGE_SIZE);
  }

  private pickCandidates(sessions: SessionViewModel[]): SessionViewModel[] {
    const byTheaterAndDay = new Map<string, SessionViewModel>();

    for (const session of sessions) {
      if (!session.enabled) {
        continue;
      }

      const key = `${session.theaterId}|${session.dateKey}`;
      const current = byTheaterAndDay.get(key);
      const hint = session.priceHint ?? Number.POSITIVE_INFINITY;
      const currentHint = current?.priceHint ?? Number.POSITIVE_INFINITY;

      if (!current || hint < currentHint) {
        byTheaterAndDay.set(key, session);
      }
    }

    return [...byTheaterAndDay.values()].sort(
      (a, b) =>
        (a.priceHint ?? Number.POSITIVE_INFINITY) -
        (b.priceHint ?? Number.POSITIVE_INFINITY)
    );
  }

  private loadPricesForCurrentFilter() {
    if (!this.hasFilters()) {
      const candidates = this.pickCandidates(this.todasSessoes());
      this.candidateIds.set(new Set(candidates.map((session) => session.id)));
      this.loadPrices(candidates);
      return;
    }

    this.loadPrices(this.displayPool());
  }

  private loadPrices(sessions: SessionViewModel[]) {
    const targets = sessions.filter(
      (session) => session.enabled && !session.priceLoaded
    );

    if (targets.length === 0) {
      return;
    }

    const withoutSection = targets.filter((session) => !session.sectionId);
    if (withoutSection.length > 0) {
      const ids = new Set(withoutSection.map((session) => session.id));
      this.todasSessoes.update((list) =>
        list.map((session) =>
          ids.has(session.id) ? { ...session, priceLoaded: true } : session
        )
      );
    }

    const withSection = targets.filter((session) => !!session.sectionId);
    if (withSection.length === 0) {
      this.loadingPrices.set(false);
      return;
    }

    this.loadingPrices.set(true);
    this.priceProgress.set({ done: 0, total: withSection.length });

    const token = ++this.priceLoadToken;
    const results = new Map<string, TicketSelection>();
    let pendingFlush = 0;

    from(withSection)
      .pipe(
        mergeMap(
          (session) =>
            this.ticketPriceService.getPrices(session.id, session.sectionId).pipe(
              tap((price) => {
                results.set(session.id, price);

                if (token !== this.priceLoadToken) {
                  return;
                }

                pendingFlush++;
                this.priceProgress.update((progress) => ({
                  done: progress.done + 1,
                  total: progress.total,
                }));

                if (pendingFlush >= FLUSH_EVERY) {
                  pendingFlush = 0;
                  this.applyPriceResults(results);
                }
              })
            ),
          PRICE_BATCH_SIZE
        ),
        finalize(() => {
          this.applyPriceResults(results);

          if (token === this.priceLoadToken) {
            this.loadingPrices.set(false);
          }
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  private applyPriceResults(results: Map<string, TicketSelection>) {
    if (results.size === 0) {
      return;
    }

    this.todasSessoes.update((list) =>
      list.map((session) => {
        const price = results.get(session.id);
        if (!price) {
          return session;
        }

        return {
          ...session,
          ...price,
          priceLoaded: true,
        };
      })
    );
  }
}

function compareSessions(a: SessionViewModel, b: SessionViewModel): number {
  if (a.enabled !== b.enabled) {
    return a.enabled ? -1 : 1;
  }

  const priceA = a.fullPrice ?? a.fromPrice ?? Number.POSITIVE_INFINITY;
  const priceB = b.fullPrice ?? b.fromPrice ?? Number.POSITIVE_INFINITY;

  if (priceA !== priceB) {
    return priceA - priceB;
  }

  return (
    a.dateKey.localeCompare(b.dateKey) ||
    a.time.localeCompare(b.time) ||
    a.theaterName.localeCompare(b.theaterName)
  );
}
