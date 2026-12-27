import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { MovieDetailsComponent, MovieDetailsData } from '../../_components/movie-details/movie-details.component';
import { MoviePosterComponent } from '../../_components/movie-poster/movie-poster.component';
import { Event as ApiEvent } from '../../interfaces/event.interface';
import { EstadoService } from '../../services/estado.service';
import {
  FilmeService,
  catalogCacheKey,
} from '../../services/filme.service';
import { AnalyticsService } from '../../services/analytics.service';
import { BreadcrumbService } from '../../services/breadcrumb.service';
import { SeoService } from '../../services/seo.service';
import { SelectedCity, SelectedCityService } from '../../services/selected-city.service';
import { ToastService } from '../../services/toast.service';
import { WatchlistService } from '../../services/watchlist.service';
import { AppDialogComponent } from '../../ui/dialog/app-dialog.component';
import {
  formatContentRating,
  formatDurationMinutes,
  normalizeText,
  pickImageUrl,
  POSTER_PLACEHOLDER,
} from '../../utils/ingresso.utils';
import { readCacheAnyAge } from '../../utils/storage';

type CatalogTab = 'emCartaz' | 'emBreve' | 'preVenda';

interface MovieCard {
  id: string;
  title: string;
  originalTitle: string;
  urlKey: string;
  posterUrl: string;
  synopsis: string;
  duration: string;
  contentRating: string;
  releaseYear: number | null;
  countryOrigin: string;
  genres: string[];
  cast: string;
  director: string;
  siteURL: string | null;
  trailers: Array<{ url?: string | null }>;
  isComingSoon: boolean;
  inPreSale: boolean;
}

interface CatalogTabView {
  id: CatalogTab;
  label: string;
  events: MovieCard[];
}

const TAB_ORDER: Array<{ id: CatalogTab; label: string }> = [
  { id: 'emCartaz', label: 'Em cartaz' },
  { id: 'emBreve', label: 'Em breve' },
  { id: 'preVenda', label: 'Pré-venda' },
];

@Component({
  selector: 'app-filmes',
  imports: [MoviePosterComponent, AppDialogComponent, MovieDetailsComponent, RouterLink],
  templateUrl: './filmes.component.html',
  styleUrl: './filmes.component.css',
})
export class FilmesComponent {
  idCity = '';
  filmes = signal<MovieCard[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  staleAt = signal<number | null>(null);
  query = signal('');
  activeTab = signal<CatalogTab>('emCartaz');
  cityName = signal<string>('');
  cityResolved = signal<SelectedCity | null>(null);
  selectedMovie = signal<MovieCard | null>(null);
  readonly skeletons = Array.from({ length: 10 });

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly filmeService = inject(FilmeService);
  private readonly estadoService = inject(EstadoService);
  private readonly selectedCity = inject(SelectedCityService);
  private readonly watchlist = inject(WatchlistService);
  private readonly toast = inject(ToastService);
  private readonly analytics = inject(AnalyticsService);
  private readonly seo = inject(SeoService);
  private readonly breadcrumbs = inject(BreadcrumbService);

  private readonly detailsDialog = viewChild(AppDialogComponent);
  private readonly catalog = signal<Record<CatalogTab, MovieCard[]>>({
    emCartaz: [],
    emBreve: [],
    preVenda: [],
  });

  protected readonly tabs = computed<CatalogTabView[]>(() => {
    const movies = this.catalog();
    return TAB_ORDER.map((tab) => ({
      id: tab.id,
      label: tab.label,
      events: movies[tab.id],
    })).filter((tab) => tab.events.length > 0);
  });

  protected readonly activeMovies = computed<MovieCard[]>(() => {
    const tabs = this.tabs();
    const active = tabs.find((tab) => tab.id === this.activeTab()) ?? tabs[0];
    if (!active) {
      return [];
    }
    const query = normalizeText(this.query());
    if (!query) {
      return active.events;
    }
    return active.events.filter(
      (movie) =>
        normalizeText(movie.title).includes(query) ||
        normalizeText(movie.originalTitle).includes(query)
    );
  });

  protected readonly activeTabIsComingSoon = computed(() => this.activeTab() === 'emBreve');

  async ngOnInit() {
    const params = this.route.snapshot.paramMap;
    const queryParams = this.route.snapshot.queryParamMap;
    this.idCity = params.get('idCity') ?? '';
    const initialQuery = (queryParams.get('q') ?? '').trim();
    this.query.set(initialQuery);
    const requestedTab = queryParams.get('aba') as CatalogTab | null;
    if (requestedTab && TAB_ORDER.some((tab) => tab.id === requestedTab)) {
      this.activeTab.set(requestedTab);
    }
    await this.load();
  }

  async load() {
    this.loading.set(true);
    this.error.set(null);
    this.staleAt.set(null);

    if (!this.idCity) {
      this.error.set('Cidade não informada.');
      this.loading.set(false);
      return;
    }

    const cacheKey = catalogCacheKey(this.idCity);

    try {
      const [catalog, states] = await Promise.all([
        firstValueFrom(this.filmeService.getCatalog(this.idCity)),
        firstValueFrom(this.estadoService.getEstados().pipe(catchError(() => of(null)))),
      ]);

      const mapped = {
        emCartaz: catalog.emCartaz.map((event) => this.toMovieCard(event)).filter((m): m is MovieCard => m !== null),
        emBreve: catalog.emBreve.map((event) => this.toMovieCard(event)).filter((m): m is MovieCard => m !== null),
        preVenda: catalog.preVenda.map((event) => this.toMovieCard(event)).filter((m): m is MovieCard => m !== null),
      };
      this.applyCatalog(mapped, null);

      const city = this.resolveCityFromStates(states);
      this.applyCity(city);
    } catch (error: unknown) {
      const cached = readCacheAnyAge<CatalogLike>(cacheKey);
      if (cached && cached.data) {
        const mapped = {
          emCartaz: (cached.data.emCartaz ?? []).map((event) => this.toMovieCard(event)).filter((m): m is MovieCard => m !== null),
          emBreve: (cached.data.emBreve ?? []).map((event) => this.toMovieCard(event)).filter((m): m is MovieCard => m !== null),
          preVenda: (cached.data.preVenda ?? []).map((event) => this.toMovieCard(event)).filter((m): m is MovieCard => m !== null),
        };
        this.applyCatalog(mapped, cached.savedAt);
        this.applyCity(this.selectedCity.findByKey(this.idCity));
      } else {
        this.error.set(
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar os filmes em cartaz.'
        );
      }
    } finally {
      this.loading.set(false);
    }
  }

  private applyCatalog(
    mapped: Record<CatalogTab, MovieCard[]>,
    staleAt: number | null
  ): void {
    this.catalog.set(mapped);
    this.staleAt.set(staleAt);
    this.filmes.set(mapped.emCartaz);

    const tabs = this.tabs();
    if (!tabs.some((tab) => tab.id === this.activeTab()) && tabs.length > 0) {
      this.activeTab.set(tabs[0].id);
    }
    this.updateBreadcrumbsAndSeo();
  }

  private applyCity(city: SelectedCity | null): void {
    if (city) {
      this.selectedCity.select(city);
      this.cityResolved.set(city);
      this.cityName.set(city.name);
      this.updateBreadcrumbsAndSeo();
    }
  }

  private resolveCityFromStates(states: unknown): SelectedCity | null {
    if (!Array.isArray(states)) {
      return this.selectedCity.findByKey(this.idCity);
    }
    for (const state of states as Array<{ uf?: string; name?: string; cities?: Array<Record<string, unknown>> }>) {
      for (const city of state.cities ?? []) {
        if (city['id'] === this.idCity) {
          return {
            id: String(city['id']),
            name: String(city['name'] ?? ''),
            uf: String(city['uf'] ?? state.uf ?? ''),
            state: String(city['state'] ?? state.name ?? ''),
            urlKey: typeof city['urlKey'] === 'string' ? city['urlKey'] : undefined,
            timeZone: typeof city['timeZone'] === 'string' ? city['timeZone'] : null,
          };
        }
      }
    }
    return this.selectedCity.findByKey(this.idCity);
  }

  private updateBreadcrumbsAndSeo(): void {
    const city = this.cityResolved();
    const cityLabel = city ? `${city.name} (${city.uf})` : 'Cidade';
    this.breadcrumbs.set([
      { label: 'Início', link: '/' },
      { label: city ? city.name : 'Filmes' },
      { label: 'Filmes em cartaz' },
    ]);
    this.seo.setPage({
      title: city
        ? `Filmes em cartaz em ${cityLabel}`
        : 'Filmes em cartaz',
      description: city
        ? `Veja os filmes em cartaz em ${city.name} (${city.uf}), em breve e em pré-venda, com sessões e preços de bilheteria sem taxa de serviço.`
        : 'Veja os filmes em cartaz, em breve e em pré-venda com sessões e preços sem taxa de serviço.',
      url: `/filmes/${this.idCity}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: city ? `Filmes em cartaz em ${city.name}` : 'Filmes em cartaz',
        itemListElement: this.activeMovies().slice(0, 30).map((movie, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: movie.title,
          url: `https://bilhetemixuruca.pages.dev/filmes/${this.idCity}/sessoes/${movie.id}/${movie.urlKey}`,
        })),
      },
    });
  }

  protected onQueryInput(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.query.set(value);
    this.syncUrl();
  }

  protected clearQuery(): void {
    this.query.set('');
    this.syncUrl();
  }

  protected selectTab(tab: CatalogTab): void {
    this.activeTab.set(tab);
    this.syncUrl();
    this.updateBreadcrumbsAndSeo();
  }

  protected metaFor(movie: MovieCard): string {
    const rating = formatContentRating(movie.contentRating);
    const duration = formatDurationMinutes(movie.duration);
    const parts = [rating, duration, movie.releaseYear ? String(movie.releaseYear) : null].filter(
      (part): part is string => !!part
    );
    return parts.join(' · ');
  }

  protected openDetails(movie: MovieCard): void {
    this.selectedMovie.set(movie);
    this.analytics.track('movie_details_opened', { eventId: movie.id });
    this.detailsDialog()?.open();
  }

  protected closeDetails(): void {
    this.detailsDialog()?.close();
  }

  protected goToSessions(movie: MovieCard): void {
    this.closeDetails();
    this.analytics.track('movie_opened', { eventId: movie.id });
    void this.router.navigate(['/filmes', this.idCity, 'sessoes', movie.id, movie.urlKey]);
  }

  protected onMovieOpened(movie: MovieCard): void {
    this.analytics.track('movie_opened', { eventId: movie.id });
  }

  protected isWatched(movie: MovieCard): boolean {
    return this.watchlist.has(this.idCity, movie.id);
  }

  protected toggleWatchlist(movie: MovieCard): void {
    const added = this.watchlist.toggle({
      cityId: this.idCity,
      cityName: this.cityName() || 'Cidade',
      eventId: movie.id,
      urlKey: movie.urlKey,
      title: movie.title,
      posterUrl: movie.posterUrl,
    });
    this.analytics.track('watchlist_toggled', { eventId: movie.id, added });
    if (added) {
      this.toast.success(`"${movie.title}" adicionado aos favoritos.`);
    } else {
      this.toast.info(`"${movie.title}" removido dos favoritos.`);
    }
  }

  protected detailsData(movie: MovieCard): MovieDetailsData {
    return {
      title: movie.title,
      originalTitle: movie.originalTitle,
      synopsis: movie.synopsis,
      duration: movie.duration,
      contentRating: movie.contentRating,
      releaseYear: movie.releaseYear,
      countryOrigin: movie.countryOrigin,
      genres: movie.genres,
      cast: movie.cast,
      director: movie.director,
      siteURL: movie.siteURL,
      trailers: movie.trailers,
      comingSoon: movie.isComingSoon,
      preSale: movie.inPreSale,
    };
  }

  protected sessionLink(movie: MovieCard): readonly unknown[] | null {
    if (this.activeTabIsComingSoon()) {
      return null;
    }
    return ['/filmes', this.idCity, 'sessoes', movie.id, movie.urlKey];
  }

  private syncUrl(): void {
    const params: Record<string, string | null> = {
      q: this.query().trim() || null,
      aba: this.activeTab() === 'emCartaz' ? null : this.activeTab(),
    };
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      replaceUrl: true,
    });
  }

  private toMovieCard(event: ApiEvent): MovieCard | null {
    if (!event.id) {
      return null;
    }

    return {
      id: event.id,
      title: event.title?.trim() || 'Filme sem título',
      originalTitle: event.originalTitle?.trim() || '',
      urlKey: event.urlKey?.trim() || event.id,
      posterUrl: pickImageUrl(event.images) ?? POSTER_PLACEHOLDER,
      synopsis: event.synopsis?.trim() || '',
      duration: event.duration ?? '',
      contentRating: event.contentRating ?? '',
      releaseYear: event.releaseYear ?? null,
      countryOrigin: event.countryOrigin?.trim() || '',
      genres: (event.genres ?? []).map((genre) => genre.trim()).filter(Boolean),
      cast: event.cast?.trim() || '',
      director: event.director?.trim() || '',
      siteURL: event.siteURL?.trim() || null,
      trailers: event.trailers ?? [],
      isComingSoon: event.isComingSoon === true,
      inPreSale: event.inPreSale === true,
    };
  }
}

interface CatalogLike {
  emCartaz?: ApiEvent[];
  emBreve?: ApiEvent[];
  preVenda?: ApiEvent[];
}
