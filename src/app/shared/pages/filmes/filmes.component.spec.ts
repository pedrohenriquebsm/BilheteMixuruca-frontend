import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { Event as ApiEvent } from '../../interfaces/event.interface';
import { State } from '../../interfaces/state.interface';
import { ToastService } from '../../services/toast.service';
import { WatchlistService } from '../../services/watchlist.service';

import { FilmesComponent } from './filmes.component';

const STATES_URL = `${environment.BACKEND_URL}/api0/v0/states`;
const CAROUSEL_URL = `${environment.BACKEND_URL}/api0/v0/carousel/1/partnership/home?carousels=em-cartaz,em-breve`;
const FALLBACK_URL = `${environment.BACKEND_URL}/api0/v0/events/city/1/partnership/home`;

const states: State[] = [
  {
    uf: 'SP',
    name: 'São Paulo',
    cities: [
      {
        id: '1',
        name: 'São Paulo',
        uf: 'SP',
        state: 'São Paulo',
        urlKey: 'sao-paulo',
        timeZone: 'America/Sao_Paulo',
      },
    ],
  },
];

const events: ApiEvent[] = [
  {
    id: 'm1',
    title: 'Ação Total',
    originalTitle: 'Total Action',
    type: 'Filme',
    urlKey: 'acao-total',
    synopsis: 'Sinopse completa',
    duration: '125',
    contentRating: '14',
    releaseYear: 2026,
    genres: ['Ação'],
    cast: 'Ator Um',
    director: 'Diretora',
    siteURL: 'https://ingresso.example/m1',
    trailers: [{ url: 'https://youtube.example/trailer' }],
    images: [{ url: 'https://cdn.example/m1.jpg', type: 'PosterPortrait' }],
  },
  {
    id: 'm2',
    title: 'Comédia Leve',
    type: 'Filme',
    urlKey: 'comedia-leve',
  },
];

const carousel = [
  { carouselSlug: 'em-cartaz', events },
  {
    carouselSlug: 'em-breve',
    events: [
      {
        id: 'm3',
        title: 'Filme Futuro',
        type: 'Filme',
        isComingSoon: true,
        urlKey: 'filme-futuro',
      },
      {
        id: 'm4',
        title: 'Pré Venda',
        type: 'Filme',
        inPreSale: true,
        urlKey: 'pre-venda',
      },
    ],
  },
];

interface SetupOptions {
  query?: Record<string, string>;
  cache?: boolean;
}

interface SetupResult {
  fixture: ComponentFixture<FilmesComponent>;
  component: FilmesComponent;
  httpMock: HttpTestingController;
  navigate: jasmine.Spy;
}

async function setup(options: SetupOptions = {}): Promise<SetupResult> {
  localStorage.clear();
  if (options.cache) {
    localStorage.setItem(
      'bm:cache:catalog:1',
      JSON.stringify({
        savedAt: Date.now(),
        data: { emCartaz: events, emBreve: [], preVenda: [] },
      })
    );
  }
  const query = options.query ?? {};
  const route = {
    snapshot: {
      paramMap: { get: (key: string) => (key === 'idCity' ? '1' : null) },
      queryParamMap: { get: (key: string) => query[key] ?? null },
    },
  };
  await TestBed.configureTestingModule({
    imports: [FilmesComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: route },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(FilmesComponent);
  const component = fixture.componentInstance;
  const httpMock = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  const navigate = spyOn(router, 'navigate').and.resolveTo(true);
  return { fixture, component, httpMock, navigate };
}

async function flushInitialLoad(
  httpMock: HttpTestingController,
  fixture: ComponentFixture<FilmesComponent>,
  options: { fail?: boolean; catalog?: unknown } = {}
): Promise<void> {
  if (options.fail) {
    httpMock
      .expectOne(CAROUSEL_URL)
      .flush('falha', { status: 500, statusText: 'Server Error' });
    httpMock
      .expectOne(FALLBACK_URL)
      .flush('falha', { status: 503, statusText: 'Unavailable' });
    httpMock
      .expectOne(STATES_URL)
      .flush('falha', { status: 503, statusText: 'Unavailable' });
  } else {
    httpMock.expectOne(CAROUSEL_URL).flush(options.catalog ?? carousel);
    httpMock.expectOne(STATES_URL).flush(states);
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('FilmesComponent', () => {
  let fixture: ComponentFixture<FilmesComponent>;
  let component: FilmesComponent;
  let httpMock: HttpTestingController;
  let navigate: jasmine.Spy;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    httpMock?.verify();
    fixture?.destroy();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('loads catalog, resolves the city, shows tabs and restores query/tab from URL', async () => {
    const created = await setup({ query: { q: 'acao', aba: 'emCartaz' } });
    fixture = created.fixture;
    component = created.component;
    httpMock = created.httpMock;
    navigate = created.navigate;

    fixture.detectChanges();
    await flushInitialLoad(httpMock, fixture);

    const instance = component as any;
    expect(instance.query()).toBe('acao');
    expect(instance.cityName()).toBe('São Paulo');
    expect(instance.tabs().map((tab: { id: string }) => tab.id)).toEqual([
      'emCartaz',
      'emBreve',
      'preVenda',
    ]);
    expect(instance.activeMovies().map((movie: { id: string }) => movie.id)).toEqual([
      'm1',
    ]);
    expect(fixture.nativeElement.textContent).toContain('1 filme(s) encontrado(s) para "acao"');

    instance.onQueryInput({ target: { value: 'total action' } });
    expect(instance.activeMovies().map((movie: { id: string }) => movie.id)).toEqual([
      'm1',
    ]);
    expect(navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: { q: 'total action', aba: null },
        replaceUrl: true,
      })
    );

    instance.selectTab('preVenda');
    fixture.detectChanges();
    expect(instance.activeTab()).toBe('preVenda');
    expect(instance.activeMovies().length).toBe(0);
    expect(navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: { q: 'total action', aba: 'preVenda' },
      })
    );
    expect(fixture.nativeElement.textContent).toContain('Pré-venda (1)');

    instance.clearQuery();
    fixture.detectChanges();
    expect(instance.activeMovies().map((movie: { id: string }) => movie.id)).toEqual([
      'm4',
    ]);
    expect(navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: { q: null, aba: 'preVenda' },
      })
    );
  });

  it('filters by search, shows empty state and clears the query', async () => {
    const created = await setup({ query: { q: 'inexistente' } });
    fixture = created.fixture;
    component = created.component;
    httpMock = created.httpMock;
    navigate = created.navigate;
    fixture.detectChanges();
    await flushInitialLoad(httpMock, fixture);

    expect(fixture.nativeElement.textContent).toContain(
      'Nenhum filme encontrado para "inexistente".'
    );
    const clear = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ).find((button) => (button as HTMLButtonElement).textContent?.includes('Limpar busca')) as
      | HTMLButtonElement
      | undefined;
    clear!.click();
    fixture.detectChanges();
    expect((component as any).query()).toBe('');
    expect((component as any).activeMovies().length).toBe(2);
    expect(navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({ queryParams: { q: null, aba: null } })
    );
  });

  it('opens details without extra API calls and toggles watchlist', async () => {
    const created = await setup();
    fixture = created.fixture;
    component = created.component;
    httpMock = created.httpMock;
    fixture.detectChanges();
    await flushInitialLoad(httpMock, fixture);

    const detailsButton = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ).find((button) => (button as HTMLButtonElement).textContent?.trim() === 'Detalhes') as HTMLButtonElement;
    detailsButton.click();
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBeTrue();
    expect(dialog.textContent).toContain('Sinopse completa');
    expect(dialog.textContent).toContain('14 anos');
    expect(dialog.textContent).toContain('Ver sessões');
    expect(dialog.querySelector('a.btn-primary')?.getAttribute('href')).toBe(
      '/filmes/1/sessoes/m1/acao-total'
    );
    httpMock.expectNone(CAROUSEL_URL);

    const watchlist = TestBed.inject(WatchlistService);
    const favorite = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ).find((button) =>
      (button as HTMLButtonElement).getAttribute('aria-label')?.startsWith(
        'Adicionar aos favoritos: Ação Total'
      )
    ) as HTMLButtonElement;
    favorite.click();
    fixture.detectChanges();
    expect(watchlist.has('1', 'm1')).toBeTrue();
    const toast = TestBed.inject(ToastService);
    expect(
      toast
        .toasts()
        .some((entry) => entry.message.includes('adicionado aos favoritos'))
    ).toBeTrue();
  });

  it('hides session CTA for coming-soon films', async () => {
    const created = await setup({ query: { aba: 'emBreve' } });
    fixture = created.fixture;
    component = created.component;
    httpMock = created.httpMock;
    fixture.detectChanges();
    await flushInitialLoad(httpMock, fixture);

    expect((component as any).activeMovies().map((movie: { id: string }) => movie.id)).toEqual([
      'm3',
    ]);
    const sessionsLinks = Array.from(
      fixture.nativeElement.querySelectorAll('a')
    ).filter((link) => (link as HTMLAnchorElement).textContent?.includes('Sessões'));
    expect(sessionsLinks.length).toBe(0);

    const detailsButton = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ).find((button) => (button as HTMLButtonElement).textContent?.trim() === 'Detalhes') as HTMLButtonElement;
    detailsButton.click();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.textContent).toContain('Sessões ainda não disponíveis para este filme.');
  });

  it('falls back to the cached catalog when offline', async () => {
    const created = await setup({ cache: true });
    fixture = created.fixture;
    component = created.component;
    httpMock = created.httpMock;
    fixture.detectChanges();
    await flushInitialLoad(httpMock, fixture, { fail: true });

    const instance = component as any;
    expect(instance.loading()).toBeFalse();
    expect(instance.error()).toBeNull();
    expect(instance.staleAt()).not.toBeNull();
    expect(instance.activeMovies().length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain(
      'Sem conexão — mostrando a última lista salva.'
    );
    expect(fixture.nativeElement.textContent).toContain('Ação Total');
  });

  it('shows an error with retry when offline and no cache exists', async () => {
    const created = await setup();
    fixture = created.fixture;
    component = created.component;
    httpMock = created.httpMock;
    fixture.detectChanges();
    await flushInitialLoad(httpMock, fixture, { fail: true });

    const instance = component as any;
    expect(instance.error()).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Tentar novamente'
    );
  });
});
