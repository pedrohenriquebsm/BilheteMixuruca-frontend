import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  Subject,
  catchError,
  distinctUntilChanged,
  finalize,
  firstValueFrom,
  from,
  map,
  mergeMap,
  of,
  takeUntil,
  tap,
} from 'rxjs';
import {
  MovieDetailsComponent,
  MovieDetailsData,
} from '../../_components/movie-details/movie-details.component';
import { DateCardComponent } from '../../_components/date-card/date-card.component';
import { MovieSessionsComponent } from '../../_components/movie-sessions/movie-sessions.component';
import { DiaDaSemana } from '../../interfaces/diadasemana.interface';
import { Event as ApiEvent } from '../../interfaces/event.interface';
import { State } from '../../interfaces/state.interface';
import {
  SessionDayView,
  SessionViewModel,
} from '../../interfaces/sessionsPayload.interface';
import { mapSessions } from '../../mappers/session.mapper';
import { AnalyticsService } from '../../services/analytics.service';
import { BreadcrumbService } from '../../services/breadcrumb.service';
import {
  EstadoService,
  STATES_CACHE_KEY,
} from '../../services/estado.service';
import { PushAlertsService } from '../../services/push-alerts.service';
import { SelectedCityService } from '../../services/selected-city.service';
import { SeoService } from '../../services/seo.service';
import {
  SessionService,
  readCachedSessions,
  sessionsCacheKey,
} from '../../services/session.service';
import { ShareService } from '../../services/share.service';
import { TicketPriceService } from '../../services/ticket-price.service';
import { ToastService } from '../../services/toast.service';
import { WatchlistService } from '../../services/watchlist.service';
import { parseDurationMinutes } from '../../utils/calendar.utils';
import {
  DEFAULT_TIME_ZONE,
  formatClockTime,
  formatShortDateTime,
} from '../../utils/date-time.utils';
import {
  buildMapsUrl,
  formatBrl,
  formatContentRating,
  formatUrlKeyAsTitle,
  getMinSessionPrice,
  isLanguageLabel,
  languageKindLabel,
  normalizeText,
  pickImageUrl,
  POSTER_PLACEHOLDER,
  type LanguageKind,
  type TimeFilterMode,
} from '../../utils/ingresso.utils';
import {
  DEFAULT_SESSION_FILTERS,
  SessionFilters,
  SessionSort,
  compareSessions,
  hasActiveSessionFilters,
  hasNonDefaultControls,
  parseSessionFilters,
  sessionFiltersToQuery,
  sessionMatchesFilters,
} from '../../utils/session-filters';
import { readCacheAnyAge, writeCache } from '../../utils/storage';

const PAGE_SIZE = 100;
const PRICE_BATCH_SIZE = 8;
const FLUSH_EVERY = 20;

interface TheaterOption {
  id: string;
  name: string;
}

function filtersEqual(a: SessionFilters, b: SessionFilters): boolean {
  return (
    a.day === b.day &&
    a.theater === b.theater &&
    a.timeMode === b.timeMode &&
    a.timeStart === b.timeStart &&
    a.timeEnd === b.timeEnd &&
    a.language === b.language &&
    a.format === b.format &&
    a.sort === b.sort &&
    a.fromNow === b.fromNow &&
    a.showAll === b.showAll
  );
}

@Component({
  selector: 'app-sessions',
  imports: [
    MovieSessionsComponent,
    DateCardComponent,
    MovieDetailsComponent,
    RouterLink,
  ],
  templateUrl: './sessions.component.html',
  styleUrl: './sessions.component.css',
})
export class SessionsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sessionService = inject(SessionService);
  private readonly estadoService = inject(EstadoService);
  private readonly ticketPriceService = inject(TicketPriceService);
  private readonly selectedCity = inject(SelectedCityService);
  private readonly watchlist = inject(WatchlistService);
  private readonly pushAlerts = inject(PushAlertsService);
  private readonly toast = inject(ToastService);
  private readonly shareService = inject(ShareService);
  private readonly analytics = inject(AnalyticsService);
  private readonly seo = inject(SeoService);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly destroyRef = inject(DestroyRef);

  private idCity = '';
  private idMovie = '';
  private urlMovie = '';

  readonly nomeFilme = signal('');
  readonly eventDetails = signal<ApiEvent | null>(null);
  readonly dias = signal<SessionDayView[]>([]);
  readonly todasSessoes = signal<SessionViewModel[]>([]);
  readonly loading = signal(true);
  readonly loadingPrices = signal(false);
  readonly priceProgress = signal({ done: 0, total: 0 });
  readonly error = signal<string | null>(null);
  readonly staleAt = signal<number | null>(null);
  readonly filters = signal<SessionFilters>({ ...DEFAULT_SESSION_FILTERS });
  readonly highlightSessionId = signal<string | null>(null);
  readonly visibleCount = signal(PAGE_SIZE);
  readonly online = signal(
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  readonly cityResolved = signal<{
    id: string;
    name: string;
    uf: string;
    state: string;
    urlKey?: string;
    timeZone?: string | null;
  } | null>(null);
  readonly skeletons = Array.from({ length: 8 });

  private readonly candidateIds = signal<Set<string>>(new Set());
  private readonly priceCancel$ = new Subject<void>();
  private priceLoadToken = 0;
  private initialized = false;
  private loadSeq = 0;
  private readonly windowCleanup: Array<() => void> = [];

  readonly isFavorite = computed(() =>
    this.watchlist.has(this.idCity, this.idMovie)
  );

  readonly cityTimeZone = computed(
    () => this.cityResolved()?.timeZone || DEFAULT_TIME_ZONE
  );

  readonly detailsData = computed<MovieDetailsData | null>(() => {
    const event = this.eventDetails();
    if (!event) {
      return null;
    }
    return {
      title: event.title?.trim() || this.nomeFilme(),
      originalTitle: event.originalTitle,
      synopsis: event.synopsis,
      duration: event.duration,
      contentRating: event.contentRating,
      releaseYear: event.releaseYear,
      premiereYear: event.premiereDate?.year ?? null,
      countryOrigin: event.countryOrigin,
      genres: event.genres,
      cast: event.cast,
      director: event.director,
      siteURL: event.siteURL,
      trailers: event.trailers,
      comingSoon: event.isComingSoon === true,
      preSale: event.inPreSale === true,
    };
  });

  readonly durationMinutes = computed(() =>
    parseDurationMinutes(this.eventDetails()?.duration)
  );

  readonly theaters = computed<TheaterOption[]>(() => {
    const map = new Map<string, string>();
    for (const session of this.todasSessoes()) {
      if (!map.has(session.theaterId)) {
        map.set(session.theaterId, session.theaterName);
      }
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  });

  readonly languageOptions = computed<Array<{ value: LanguageKind; label: string }>>(() => {
    const seen = new Set<LanguageKind>();
    for (const session of this.todasSessoes()) {
      if (session.languageKind) {
        seen.add(session.languageKind);
      }
    }
    const order: LanguageKind[] = ['dublado', 'legendado', 'original'];
    return order
      .filter((kind) => seen.has(kind))
      .map((kind) => ({ value: kind, label: languageKindLabel(kind) }));
  });

  readonly formatOptions = computed<Array<{ value: string; label: string }>>(() => {
    const map = new Map<string, string>();
    for (const session of this.todasSessoes()) {
      for (const type of session.types) {
        if (!type || isLanguageLabel(type)) {
          continue;
        }
        const value = normalizeText(type);
        if (value && !map.has(value)) {
          map.set(value, type.trim());
        }
      }
    }
    return [...map.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  });

  readonly minPriceByDay = computed(() => {
    const result = new Map<string, number>();
    for (const session of this.todasSessoes()) {
      if (!session.enabled) {
        continue;
      }
      const price = getMinSessionPrice(session);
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

  readonly savedAtLabel = computed(() => {
    const savedAt = this.staleAt();
    return savedAt ? formatShortDateTime(savedAt) : '';
  });

  readonly hasFilters = computed(() => hasActiveSessionFilters(this.filters()));
  readonly hasAnyControl = computed(() => hasNonDefaultControls(this.filters()));

  readonly activeFilterCount = computed(() => {
    const f = this.filters();
    let count = 0;
    if (f.day) count++;
    if (f.theater) count++;
    if (f.timeMode !== 'none' && f.timeStart) count++;
    if (f.language) count++;
    if (f.format) count++;
    if (f.fromNow) count++;
    if (f.sort !== 'preco') count++;
    if (f.showAll) count++;
    return count;
  });

  /**
   * Sem filtros restritivos, a lista padrão mostra apenas as sessões
   * candidatas (menor preço por cinema/dia) e as esgotadas.
   * Com filtro restritivo ou "todas=1", mostra todas as sessões do recorte.
   */
  readonly displayPool = computed(() => {
    const filters = this.filters();
    const all = this.todasSessoes();
    if (hasActiveSessionFilters(filters) || filters.showAll) {
      return all;
    }
    const candidates = this.candidateIds();
    return all.filter(
      (session) => candidates.has(session.id) || !session.enabled
    );
  });

  readonly filteredSessions = computed(() => {
    const filters = this.filters();
    const timeZone = this.cityTimeZone();
    const now = new Date();
    return this.displayPool()
      .filter((session) =>
        sessionMatchesFilters(session, filters, timeZone, now)
      )
      .sort((a, b) => compareSessions(a, b, filters.sort));
  });

  readonly visibleSessions = computed(() =>
    this.filteredSessions().slice(0, this.visibleCount())
  );

  readonly hasMore = computed(
    () => this.filteredSessions().length > this.visibleCount()
  );

  readonly totalSessions = computed(() => this.filteredSessions().length);

  readonly invalidDay = computed(() => {
    const day = this.filters().day;
    return !!day && !this.dias().some((item) => item.key === day);
  });

  readonly priceFreshnessLabel = computed(() => {
    let latest = 0;
    for (const session of this.todasSessoes()) {
      if (session.priceFetchedAt && session.priceFetchedAt > latest) {
        latest = session.priceFetchedAt;
      }
    }
    return latest > 0 ? `Preços consultados às ${formatClockTime(latest)}` : '';
  });

  readonly hasLoadedPrice = computed(() =>
    this.todasSessoes().some((session) => session.priceFetchedAt !== null)
  );

  readonly cheapestIds = computed<Set<string>>(() => {
    if (this.loadingPrices()) {
      return new Set<string>();
    }
    const loaded = this.filteredSessions().filter(
      (session) =>
        session.enabled &&
        session.priceStatus === 'loaded' &&
        getMinSessionPrice(session) !== null
    );
    if (loaded.length === 0) {
      return new Set<string>();
    }
    let min = Number.POSITIVE_INFINITY;
    for (const session of loaded) {
      const price = getMinSessionPrice(session);
      if (price !== null && price < min) {
        min = price;
      }
    }
    return new Set(
      loaded
        .filter((session) => getMinSessionPrice(session) === min)
        .map((session) => session.id)
    );
  });

  readonly cheapestSummaryText = computed<string | null>(() => {
    if (this.loadingPrices()) {
      return null;
    }
    const prices = this.filteredSessions()
      .filter(
        (session) =>
          session.enabled &&
          session.priceStatus === 'loaded' &&
          getMinSessionPrice(session) !== null
      )
      .map((session) => getMinSessionPrice(session) as number)
      .sort((a, b) => a - b);
    if (prices.length === 0) {
      return null;
    }
    const min = prices[0];
    const next = prices.find((price) => price > min);
    if (next === undefined) {
      return `Menor preço: ${formatBrl(min)}`;
    }
    return `Menor preço: ${formatBrl(min)} · economize até ${formatBrl(next - min)} em relação à próxima opção`;
  });

  ngOnInit(): void {
    this.bindWindowEvents();

    this.route.paramMap
      .pipe(
        map(
          (params) =>
            `${params.get('idCity') ?? ''}|${params.get('idMovie') ?? ''}|${
              params.get('urlMovie') ?? ''
            }`
        ),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((key) => {
        const [idCity, idMovie, urlMovie] = key.split('|');
        this.idCity = idCity ?? '';
        this.idMovie = idMovie ?? '';
        this.urlMovie = urlMovie ?? '';
        void this.load();
      });

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const highlight = (params.get('sessao') ?? '').trim() || null;
        this.highlightSessionId.set(highlight);

        if (!this.initialized) {
          return;
        }

        const parsed = parseSessionFilters(params);
        if (filtersEqual(parsed, this.filters())) {
          if (highlight) {
            this.scheduleHighlightScroll();
          }
          return;
        }

        this.filters.set(parsed);
        this.visibleCount.set(PAGE_SIZE);
        this.cancelCurrentPriceLoad();
        this.resetLoadingToIdle();
        this.loadingPrices.set(false);
        this.priceProgress.set({ done: 0, total: 0 });
        this.analytics.track('filter_applied', {
          filters: this.activeFilterNames(parsed),
        });
        this.loadPricesForCurrentFilter();
        this.scheduleHighlightScroll();
      });
  }

  private bindWindowEvents(): void {
    if (typeof window === 'undefined') {
      return;
    }
    const onOnline = (): void => {
      this.online.set(true);
      if (this.todasSessoes().some((session) => session.priceStatus === 'error')) {
        this.todasSessoes.update((list) =>
          list.map((session) =>
            session.priceStatus === 'error'
              ? {
                  ...session,
                  priceStatus: 'idle' as const,
                  priceLoaded: false,
                }
              : session
          )
        );
        this.loadPricesForCurrentFilter();
      }
    };
    const onOffline = (): void => {
      this.online.set(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    this.windowCleanup.push(() => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    });
    this.destroyRef.onDestroy(() => {
      for (const cleanup of this.windowCleanup) {
        cleanup();
      }
      this.windowCleanup.length = 0;
      this.priceCancel$.complete();
    });
  }

  async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.initialized = false;
    this.cancelCurrentPriceLoad();
    this.resetLoadingToIdle();
    this.resetPriceProgress();

    this.loading.set(true);
    this.error.set(null);
    this.staleAt.set(null);
    this.dias.set([]);
    this.todasSessoes.set([]);
    this.candidateIds.set(new Set());
    this.visibleCount.set(PAGE_SIZE);
    this.cityResolved.set(null);
    this.eventDetails.set(null);
    this.nomeFilme.set(formatUrlKeyAsTitle(this.urlMovie));

    const query = this.route.snapshot.queryParamMap;
    this.filters.set(parseSessionFilters(query));
    this.highlightSessionId.set((query.get('sessao') ?? '').trim() || null);

    if (!this.idCity || !this.idMovie) {
      this.error.set('Cidade ou filme não informado.');
      this.loading.set(false);
      return;
    }

    const sessionsKey = sessionsCacheKey(this.idCity, this.idMovie);
    const eventKey = `bm:cache:event:${this.idMovie}:${this.urlMovie}`;

    try {
      const [days, event, states] = await Promise.all([
        firstValueFrom(
          this.sessionService.getAllSessions(this.idCity, this.idMovie)
        ),
        firstValueFrom(
          this.sessionService
            .getEvent(this.idMovie, this.urlMovie)
            .pipe(catchError(() => of(null)))
        ),
        firstValueFrom(
          this.estadoService
            .getEstados()
            .pipe(catchError(() => of<State[] | null>(null)))
        ),
      ]);

      if (seq !== this.loadSeq) {
        return;
      }

      let resolvedEvent = event ?? null;
      if (resolvedEvent) {
        writeCache(eventKey, resolvedEvent);
      } else {
        const cachedEvent = readCacheAnyAge<ApiEvent>(eventKey);
        resolvedEvent = cachedEvent?.data ?? null;
      }

      this.applyLoaded(days, resolvedEvent, states, seq, null);
    } catch (error: unknown) {
      if (seq !== this.loadSeq) {
        return;
      }
      const cached = readCachedSessions(this.idCity, this.idMovie);
      if (cached && Array.isArray(cached.data)) {
        const cachedEvent = readCacheAnyAge<ApiEvent>(eventKey)?.data ?? null;
        const cachedStates =
          readCacheAnyAge<State[]>(STATES_CACHE_KEY)?.data ?? null;
        this.applyLoaded(
          cached.data,
          cachedEvent,
          cachedStates,
          seq,
          cached.savedAt
        );
      } else {
        this.error.set(
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar as sessões deste filme.'
        );
        this.loading.set(false);
      }
    }
  }

  private applyLoaded(
    days: DiaDaSemana[],
    event: ApiEvent | null,
    states: State[] | null,
    seq: number,
    staleAt: number | null
  ): void {
    if (seq !== this.loadSeq) {
      return;
    }
    const mapped = mapSessions(days);
    if (event?.title?.trim()) {
      this.nomeFilme.set(event.title.trim());
    }
    this.eventDetails.set(event);
    this.dias.set(mapped.days);
    this.todasSessoes.set(mapped.sessions);
    this.staleAt.set(staleAt);
    this.loading.set(false);
    this.initialized = true;

    this.resolveCity(states);
    this.updateSeoAndBreadcrumbs();
    this.loadPricesForCurrentFilter();
    this.scheduleHighlightScroll();
  }

  private resolveCity(states: State[] | null): void {
    const fromStates = this.findCityInStates(states, this.idCity);
    const stored = this.selectedCity.findByKey(this.idCity);
    const resolved = fromStates
      ? {
          ...stored,
          ...fromStates,
          timeZone: fromStates.timeZone ?? stored?.timeZone ?? null,
        }
      : stored;
    if (!resolved) {
      return;
    }
    if (fromStates) {
      this.selectedCity.select(fromStates);
    }
    this.cityResolved.set(resolved);
  }

  private findCityInStates(
    states: State[] | null,
    idCity: string
  ): {
    id: string;
    name: string;
    uf: string;
    state: string;
    urlKey?: string;
    timeZone?: string | null;
  } | null {
    if (!Array.isArray(states)) {
      return null;
    }
    for (const state of states) {
      for (const city of state.cities ?? []) {
        if (city.id === idCity) {
          return {
            id: city.id,
            name: city.name,
            uf: city.uf || state.uf,
            state: city.state || state.name,
            urlKey: city.urlKey,
            timeZone: city.timeZone ?? null,
          };
        }
      }
    }
    return null;
  }

  private updateSeoAndBreadcrumbs(): void {
    const city = this.cityResolved();
    const title = this.nomeFilme();
    const event = this.eventDetails();
    const path = `/filmes/${this.idCity}/sessoes/${this.idMovie}/${this.urlMovie}`;
    const poster = pickImageUrl(event?.images);

    this.breadcrumbs.set([
      { label: 'Início', link: '/' },
      city
        ? { label: city.name, link: ['/filmes', city.id] }
        : { label: 'Filmes', link: '/' },
      { label: title },
    ]);

    const description =
      event?.synopsis?.trim().slice(0, 155) ||
      `Sessões, horários e preços de bilheteria sem taxa de serviço para ${title}${
        city ? ` em ${city.name} (${city.uf})` : ''
      }.`;

    let jsonLd: Record<string, unknown> | null = null;
    if (event) {
      const duration = this.durationMinutes();
      const movie: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'Movie',
        name: title,
        description: event.synopsis?.trim() || undefined,
        image: poster || undefined,
        contentRating: formatContentRating(event.contentRating) || undefined,
        duration: duration ? `PT${duration}M` : undefined,
        datePublished: event.releaseYear ? String(event.releaseYear) : undefined,
        genre: event.genres?.length ? event.genres : undefined,
      };
      if (event.director?.trim()) {
        movie['director'] = { '@type': 'Person', name: event.director.trim() };
      }
      if (event.cast?.trim()) {
        movie['actor'] = event.cast
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean)
          .slice(0, 8)
          .map((name) => ({ '@type': 'Person', name }));
      }
      jsonLd = movie;
    }

    this.seo.setPage({
      title: `${title} — sessões, horários e preços`,
      description,
      url: path,
      image: poster,
      jsonLd,
    });
  }

  protected onSelectDay(dayKey: string | null): void {
    this.updateFilters({ day: dayKey }, 'day');
  }

  protected onTheaterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement | null)?.value ?? '';
    this.updateFilters({ theater: value || null }, 'theater');
  }

  protected onLanguageChange(event: Event): void {
    const value = (event.target as HTMLSelectElement | null)?.value ?? '';
    const language = (['dublado', 'legendado', 'original'] as const).includes(
      value as LanguageKind
    )
      ? (value as LanguageKind)
      : '';
    this.updateFilters({ language }, 'language');
  }

  protected onFormatChange(event: Event): void {
    const value = (event.target as HTMLSelectElement | null)?.value ?? '';
    this.updateFilters({ format: value }, 'format');
  }

  protected onSortChange(event: Event): void {
    const value = (event.target as HTMLSelectElement | null)?.value ?? 'preco';
    const sort: SessionSort =
      value === 'horario' || value === 'cinema' ? value : 'preco';
    this.updateFilters({ sort }, undefined);
  }

  protected onTimeModeChange(event: Event): void {
    const value = ((event.target as HTMLSelectElement | null)?.value ??
      'none') as TimeFilterMode;
    const mode: TimeFilterMode = (
      ['none', 'from', 'before', 'between', 'exact'] as const
    ).includes(value)
      ? value
      : 'none';
    const next: Partial<SessionFilters> = { timeMode: mode };
    if (mode === 'none') {
      next.timeStart = '';
      next.timeEnd = '';
    } else if (mode !== 'between') {
      next.timeEnd = '';
    }
    this.updateFilters(next, 'time');
  }

  protected onTimeStartChange(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.updateFilters({ timeStart: value }, 'time');
  }

  protected onTimeEndChange(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.updateFilters({ timeEnd: value }, 'time');
  }

  protected onFromNowChange(event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ?? false;
    this.updateFilters({ fromNow: checked }, 'from_now');
  }

  protected toggleShowAll(): void {
    const showAll = !this.filters().showAll;
    this.updateFilters({ showAll }, undefined);
    if (showAll) {
      this.analytics.track('show_all_sessions', {
        total: this.todasSessoes().length,
      });
    }
  }

  protected resetFilters(): void {
    const next: SessionFilters = { ...DEFAULT_SESSION_FILTERS };
    this.filters.set(next);
    this.visibleCount.set(PAGE_SIZE);
    this.cancelCurrentPriceLoad();
    this.resetLoadingToIdle();
    this.loadingPrices.set(false);
    this.priceProgress.set({ done: 0, total: 0 });
    this.syncUrl(next);
    this.analytics.track('filters_cleared');
    this.loadPricesForCurrentFilter();
  }

  protected loadMore(): void {
    this.visibleCount.update((count) => count + PAGE_SIZE);
    this.scheduleHighlightScroll();
  }

  protected minPriceForDay(dayKey: string): number | null {
    return this.minPriceByDay().get(dayKey) ?? null;
  }

  protected mapsUrlFor(session: SessionViewModel): string | null {
    if (session.theaterAddress) {
      return buildMapsUrl(
        [session.theaterName, session.theaterAddress].filter(Boolean).join(', ')
      );
    }
    if (session.theaterLat !== null && session.theaterLng !== null) {
      return buildMapsUrl(`${session.theaterLat},${session.theaterLng}`);
    }
    return null;
  }

  protected wazeUrlFor(session: SessionViewModel): string | null {
    if (session.theaterLat !== null && session.theaterLng !== null) {
      return `https://www.waze.com/ul?ll=${session.theaterLat}%2C${session.theaterLng}&navigate=yes`;
    }
    const query = [session.theaterName, session.theaterAddress]
      .filter(Boolean)
      .join(', ');
    if (!query.trim()) {
      return null;
    }
    return `https://www.waze.com/ul?q=${encodeURIComponent(query)}&navigate=yes`;
  }

  protected sessionShareUrl(session: SessionViewModel): string {
    const params = new URLSearchParams({
      dia: session.dateKey,
      cinema: session.theaterId,
      sessao: session.id,
    });
    const path = `/filmes/${encodeURIComponent(
      this.idCity
    )}/sessoes/${encodeURIComponent(this.idMovie)}/${encodeURIComponent(
      this.urlMovie
    )}`;
    const origin =
      typeof window !== 'undefined' && window.location
        ? window.location.origin
        : 'https://bilhetemixuruca.pages.dev';
    return `${origin}${path}?${params.toString()}`;
  }

  protected onBuy(session: SessionViewModel): void {
    this.analytics.track('buy_clicked', {
      eventId: this.idMovie,
      theaterId: session.theaterId,
    });
  }

  protected retrySession(session: SessionViewModel): void {
    if (!session.sectionId || session.priceStatus === 'loading') {
      return;
    }
    this.ticketPriceService.invalidate(session.id, session.sectionId);
    this.todasSessoes.update((list) =>
      list.map((item) =>
        item.id === session.id
          ? {
              ...item,
              priceStatus: 'idle',
              priceLoaded: false,
              priceFetchedAt: null,
            }
          : item
      )
    );
    this.analytics.track('price_retry', { eventId: this.idMovie });
    this.loadPricesForCurrentFilter();
  }

  protected refreshPrices(): void {
    if (this.loadingPrices()) {
      return;
    }
    const targetCount = this.filteredSessions().filter(
      (session) => session.enabled && !!session.sectionId
    ).length;
    if (targetCount === 0) {
      return;
    }
    if (
      targetCount > 10 &&
      typeof window !== 'undefined' &&
      typeof window.confirm === 'function' &&
      !window.confirm(
        `Atualizar os preços de ${targetCount} sessões? Novas consultas serão feitas ao serviço.`
      )
    ) {
      return;
    }

    this.cancelCurrentPriceLoad();
    this.ticketPriceService.clearCache();
    this.todasSessoes.update((list) =>
      list.map((session) =>
        session.enabled && session.sectionId
          ? {
              ...session,
              fullPrice: null,
              halfPrice: null,
              fromPrice: null,
              priceKind: 'indisponivel',
              priceLoaded: false,
              priceStatus: 'idle',
              priceFetchedAt: null,
            }
          : session
      )
    );
    this.loadingPrices.set(false);
    this.priceProgress.set({ done: 0, total: 0 });
    this.analytics.track('prices_refreshed', { total: targetCount });
    this.loadPricesForCurrentFilter();
  }

  protected async sharePage(): Promise<void> {
    const url =
      typeof window !== 'undefined' && window.location
        ? window.location.href
        : '';
    if (!url) {
      return;
    }
    const title = `${this.nomeFilme()} — sessões, horários e preços`;
    const outcome = await this.shareService.share({
      title,
      text: 'Horários e preços de bilheteria, sem taxa de serviço.',
      url,
    });
    this.analytics.track('share_clicked', { scope: 'page', result: outcome });
    if (outcome === 'shared') {
      this.toast.info('Página compartilhada.');
    } else if (outcome === 'copied') {
      this.toast.success('Link copiado.');
    } else if (outcome === 'whatsapp') {
      this.toast.info('Abrindo compartilhamento no WhatsApp.');
    } else if (outcome === 'failed') {
      this.toast.error('Não foi possível compartilhar o link.');
    }
  }

  protected toggleFavorite(): void {
    const added = this.watchlist.toggle({
      cityId: this.idCity,
      cityName: this.cityResolved()?.name ?? 'Cidade',
      eventId: this.idMovie,
      urlKey: this.urlMovie,
      title: this.nomeFilme(),
      posterUrl:
        pickImageUrl(this.eventDetails()?.images) ?? POSTER_PLACEHOLDER,
    });
    this.analytics.track('watchlist_toggled', {
      eventId: this.idMovie,
      added,
    });
    if (added) {
      this.toast.success(`"${this.nomeFilme()}" adicionado aos favoritos.`);
    } else {
      this.toast.info(`"${this.nomeFilme()}" removido dos favoritos.`);
    }
    if (this.pushAlerts.subscribed()) {
      void this.pushAlerts.sync();
    }
  }

  protected onDetailsToggle(event: Event): void {
    if ((event.target as HTMLDetailsElement | null)?.open) {
      this.analytics.track('movie_details_opened', {
        eventId: this.idMovie,
        source: 'sessions',
      });
    }
  }

  private updateFilters(
    patch: Partial<SessionFilters>,
    filterName?: string
  ): void {
    const current = this.filters();
    const next: SessionFilters = { ...current, ...patch };
    const narrowingChanged =
      current.day !== next.day ||
      current.theater !== next.theater ||
      current.timeMode !== next.timeMode ||
      current.timeStart !== next.timeStart ||
      current.timeEnd !== next.timeEnd ||
      current.language !== next.language ||
      current.format !== next.format ||
      current.fromNow !== next.fromNow ||
      current.showAll !== next.showAll;

    this.filters.set(next);
    this.visibleCount.set(PAGE_SIZE);

    if (narrowingChanged) {
      this.cancelCurrentPriceLoad();
      this.resetLoadingToIdle();
      this.loadingPrices.set(false);
      this.priceProgress.set({ done: 0, total: 0 });
      this.loadPricesForCurrentFilter();
    }

    this.syncUrl(next);
    if (filterName) {
      this.analytics.track('filter_applied', {
        filter: filterName,
        filters: this.activeFilterNames(next),
      });
    }
  }

  private activeFilterNames(filters: SessionFilters): string {
    const names: string[] = [];
    if (filters.day) names.push('day');
    if (filters.theater) names.push('theater');
    if (filters.timeMode !== 'none' && filters.timeStart) names.push('time');
    if (filters.language) names.push('language');
    if (filters.format) names.push('format');
    if (filters.fromNow) names.push('from_now');
    if (filters.sort !== 'preco') names.push('sort');
    if (filters.showAll) names.push('show_all');
    return names.join(',');
  }

  private syncUrl(filters: SessionFilters): void {
    if (!this.initialized) {
      return;
    }
    const queryParams = sessionFiltersToQuery(filters);
    const highlight = this.highlightSessionId();
    if (highlight) {
      queryParams['sessao'] = highlight;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl: true,
    });
  }

  private loadPricesForCurrentFilter(): void {
    if (!this.initialized) {
      return;
    }
    const filters = this.filters();
    if (!hasActiveSessionFilters(filters) && !filters.showAll) {
      const candidates = this.pickCandidates(this.todasSessoes());
      this.candidateIds.set(new Set(candidates.map((session) => session.id)));
      this.loadPrices(candidates);
      return;
    }
    this.loadPrices(this.filteredSessions());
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

  private loadPrices(sessions: SessionViewModel[]): void {
    const wantedIds = new Set(
      sessions
        .filter(
          (session) =>
            session.enabled && !!session.sectionId && !session.priceLoaded
        )
        .map((session) => session.id)
    );
    if (wantedIds.size === 0) {
      return;
    }

    this.cancelCurrentPriceLoad();
    this.resetLoadingToIdle();

    // Relê os estados atuais depois do cancelamento para incluir sessões que
    // estavam "loading" e voltaram para "idle", sem perder pedidos pendentes.
    const targets = this.todasSessoes().filter(
      (session) =>
        wantedIds.has(session.id) &&
        session.enabled &&
        !!session.sectionId &&
        !session.priceLoaded &&
        session.priceStatus === 'idle'
    );
    if (targets.length === 0) {
      return;
    }

    const token = this.priceLoadToken;
    const targetIds = new Set(targets.map((session) => session.id));

    this.todasSessoes.update((list) =>
      list.map((session) =>
        targetIds.has(session.id)
          ? { ...session, priceStatus: 'loading', priceLoaded: false }
          : session
      )
    );

    this.loadingPrices.set(true);
    this.priceProgress.set({ done: 0, total: targets.length });

    const results = new Map<string, { price: TicketSelectionLike }>();
    const failures = new Set<string>();
    let pendingFlush = 0;

    from(targets)
      .pipe(
        mergeMap(
          (session) =>
            this.ticketPriceService
              .getPrices(session.id, session.sectionId as string)
              .pipe(
                map((price) => ({ session, price, failed: false as const })),
                catchError(() =>
                  of({ session, price: null, failed: true as const })
                )
              ),
          PRICE_BATCH_SIZE
        ),
        tap((result) => {
          if (result.failed) {
            failures.add(result.session.id);
          } else if (result.price) {
            results.set(result.session.id, { price: result.price });
          }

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
            this.applyPriceResults(results, failures);
          }
        }),
        finalize(() => {
          if (token === this.priceLoadToken) {
            this.applyPriceResults(results, failures);
            this.loadingPrices.set(false);
            this.checkWatchlistPriceDrop();
            this.scheduleHighlightScroll();
          } else {
            // Cancelado por uma nova consulta: aproveita sucessos já baixados e
            // devolve o que ficou "carregando" para ocioso.
            this.applyPriceResults(results, new Set<string>());
            this.resetLoadingToIdle();
          }
        }),
        takeUntil(this.priceCancel$),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  private applyPriceResults(
    results: Map<string, { price: TicketSelectionLike }>,
    failures: Set<string>
  ): void {
    if (results.size === 0 && failures.size === 0) {
      return;
    }
    const now = Date.now();
    this.todasSessoes.update((list) =>
      list.map((session) => {
        const result = results.get(session.id);
        if (result) {
          const price = result.price;
          const unavailable =
            price.priceKind === 'indisponivel' ||
            (price.fullPrice === null && price.fromPrice === null);
          return {
            ...session,
            fullPrice: price.fullPrice,
            halfPrice: price.halfPrice,
            fromPrice: price.fromPrice,
            priceKind: price.priceKind,
            priceLoaded: true,
            priceStatus: unavailable
              ? ('unavailable' as const)
              : ('loaded' as const),
            priceFetchedAt: now,
          };
        }
        if (failures.has(session.id)) {
          return {
            ...session,
            priceStatus: 'error' as const,
            priceLoaded: false,
          };
        }
        return session;
      })
    );
  }

  private checkWatchlistPriceDrop(): void {
    const prices = this.todasSessoes()
      .filter((session) => session.enabled && session.priceStatus === 'loaded')
      .map((session) => getMinSessionPrice(session))
      .filter((price): price is number => price !== null && price > 0);
    if (prices.length === 0) {
      return;
    }
    const minPrice = Math.min(...prices);
    const notice = this.watchlist.recordMinPrice(
      this.idCity,
      this.idMovie,
      minPrice
    );
    if (notice) {
      this.toast.success(
        `O preço de ${this.nomeFilme()} caiu: de ${formatBrl(
          notice.previousPrice
        )} por ${formatBrl(notice.newPrice)}.`
      );
      this.analytics.track('price_drop_noticed', { eventId: this.idMovie });
    }
  }

  private cancelCurrentPriceLoad(): void {
    this.priceLoadToken++;
    this.priceCancel$.next();
  }

  private resetLoadingToIdle(): void {
    this.todasSessoes.update((list) =>
      list.some((session) => session.priceStatus === 'loading')
        ? list.map((session) =>
            session.priceStatus === 'loading'
              ? { ...session, priceStatus: 'idle' as const, priceLoaded: false }
              : session
          )
        : list
    );
  }

  private resetPriceProgress(): void {
    this.loadingPrices.set(false);
    this.priceProgress.set({ done: 0, total: 0 });
  }

  private scheduleHighlightScroll(): void {
    const id = this.highlightSessionId();
    if (!id || typeof window === 'undefined') {
      return;
    }
    const index = this.filteredSessions().findIndex(
      (session) => session.id === id
    );
    if (index < 0) {
      return;
    }
    if (index >= this.visibleCount()) {
      this.visibleCount.set(index + 10);
    }
    setTimeout(() => {
      const element = document.getElementById(`session-${id}`);
      element?.scrollIntoView({ block: 'center' });
    }, 60);
  }
}

interface TicketSelectionLike {
  fullPrice: number | null;
  halfPrice: number | null;
  fromPrice: number | null;
  priceKind: 'inteira' | 'promocional' | 'indisponivel';
}
