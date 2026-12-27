import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { DiaDaSemana } from '../../interfaces/diadasemana.interface';
import { State } from '../../interfaces/state.interface';
import { AnalyticsService } from '../../services/analytics.service';
import { ShareService } from '../../services/share.service';
import { ToastService } from '../../services/toast.service';
import { WatchlistService } from '../../services/watchlist.service';

import { SessionsComponent } from './sessions.component';

const SESSIONS_URL = `${environment.BACKEND_URL}/api0/v0/sessions/city/1/event/10/partnership/home`;
const EVENT_URL = `${environment.BACKEND_URL}/api0/v0/events/10/partnership/home`;
const FALLBACK_EVENT_URL = `${environment.BACKEND_URL}/api0/v0/events/url-key/filme-teste/partnership/home`;
const STATES_URL = `${environment.BACKEND_URL}/api0/v0/states`;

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

const eventPayload = {
  id: '10',
  title: 'Filme Teste',
  synopsis: 'Uma sinopse longa o suficiente para a descrição.',
  duration: '100',
  contentRating: '14',
  releaseYear: 2026,
  genres: ['Ação'],
  cast: 'Ator Um, Atriz Dois',
  director: 'Diretora',
  images: [
    { url: 'https://cdn.example/poster.jpg', type: 'PosterPortrait' },
  ],
};

const daysPayload: DiaDaSemana[] = [
  {
    date: '2099-12-27',
    dateFormatted: '27/12',
    dayOfWeek: 'sábado',
    isToday: false,
    theaters: [
      {
        id: 't1',
        name: 'Cinema Alfa',
        address: 'Rua A',
        number: '10',
        neighborhood: 'Centro',
        cityName: 'São Paulo',
        uf: 'SP',
        geolocation: { lat: -23.55, lng: -46.63 },
        rooms: [
          {
            name: 'Sala 1',
            sessions: [
              {
                id: 's1',
                defaultSector: 'sec1',
                enabled: true,
                siteURL: 'https://checkout.example/s1',
                types: [
                  { name: 'Legendado', alias: 'LEG', display: true },
                  { name: '3D', alias: '3D', display: true },
                ],
                date: {
                  localDate: '2099-12-27T14:00:00-03:00',
                  hour: '14:00',
                  dayOfWeek: 'sábado',
                  dayAndMonth: '27/12',
                  isToday: false,
                },
                price: 30,
              },
              {
                id: 's2',
                defaultSector: 'sec2',
                enabled: true,
                siteURL: 'https://checkout.example/s2',
                types: [{ name: 'Dublado', alias: 'DUB', display: true }],
                date: {
                  localDate: '2099-12-27T18:00:00-03:00',
                  hour: '18:00',
                  dayOfWeek: 'sábado',
                  dayAndMonth: '27/12',
                },
                price: 30,
              },
            ],
          },
        ],
      },
      {
        id: 't2',
        name: 'Cinema Beta',
        address: 'Av. B',
        number: '20',
        neighborhood: 'Jardins',
        cityName: 'São Paulo',
        uf: 'SP',
        rooms: [
          {
            name: 'Sala 2',
            sessions: [
              {
                id: 's3',
                defaultSector: 'sec3',
                enabled: true,
                siteURL: 'https://checkout.example/s3',
                types: [
                  { name: 'Legendado', alias: 'LEG', display: true },
                  { name: 'IMAX', alias: 'IMAX', display: true },
                ],
                date: {
                  localDate: '2099-12-27T21:30:00-03:00',
                  hour: '21:30',
                  dayOfWeek: 'sábado',
                  dayAndMonth: '27/12',
                },
                price: 20,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    date: '2000-01-01',
    dateFormatted: '01/01',
    dayOfWeek: 'sábado',
    isToday: false,
    theaters: [
      {
        id: 't1',
        name: 'Cinema Alfa',
        rooms: [
          {
            name: 'Sala 1',
            sessions: [
              {
                id: 's5',
                defaultSector: 'sec5',
                enabled: true,
                siteURL: 'https://checkout.example/s5',
                types: [{ name: 'Dublado', alias: 'DUB', display: true }],
                date: {
                  localDate: '2000-01-01T12:00:00-03:00',
                  hour: '12:00',
                  dayOfWeek: 'sábado',
                  dayAndMonth: '01/01',
                },
                price: 15,
              },
            ],
          },
        ],
      },
    ],
  },
];

const priceTable: Record<string, number> = {
  s1: 30,
  s2: 50,
  s3: 20,
  s5: 15,
};

function mapOf(values: Record<string, string>): {
  get: (key: string) => string | null;
  has: (key: string) => boolean;
} {
  return {
    get: (key: string) => values[key] ?? null,
    has: (key: string) => key in values,
  };
}

interface SetupOptions {
  query?: Record<string, string>;
  days?: DiaDaSemana[];
  cache?: boolean;
}

interface SetupResult {
  fixture: ComponentFixture<SessionsComponent>;
  component: SessionsComponent;
  httpMock: HttpTestingController;
  navigate: jasmine.Spy;
  querySubject: BehaviorSubject<ReturnType<typeof mapOf>>;
  toast: { success: jasmine.Spy; info: jasmine.Spy; error: jasmine.Spy };
  share: { share: jasmine.Spy };
  analytics: { track: jasmine.Spy };
}

async function setup(options: SetupOptions = {}): Promise<SetupResult> {
  localStorage.clear();
  if (options.cache) {
    localStorage.setItem(
      'bm:cache:sessions:1:10',
      JSON.stringify({ savedAt: Date.now(), data: daysPayload })
    );
    localStorage.setItem(
      'bm:cache:event:10:filme-teste',
      JSON.stringify({ savedAt: Date.now(), data: eventPayload })
    );
    localStorage.setItem(
      'bm:cache:states',
      JSON.stringify({ savedAt: Date.now(), data: states })
    );
  }
  const query = options.query ?? {};
  const querySubject = new BehaviorSubject(mapOf(query));
  const route = {
    paramMap: of(mapOf({ idCity: '1', idMovie: '10', urlMovie: 'filme-teste' })),
    queryParamMap: querySubject.asObservable(),
    snapshot: { queryParamMap: mapOf(query) },
  };
  const toast = {
    success: jasmine.createSpy('success'),
    info: jasmine.createSpy('info'),
    error: jasmine.createSpy('error'),
  };
  const share = { share: jasmine.createSpy('share').and.resolveTo('copied') };
  const analytics = { track: jasmine.createSpy('track') };

  await TestBed.configureTestingModule({
    imports: [SessionsComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: route },
      { provide: ToastService, useValue: toast },
      { provide: ShareService, useValue: share },
      { provide: AnalyticsService, useValue: analytics },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(SessionsComponent);
  const component = fixture.componentInstance;
  const httpMock = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  const navigate = spyOn(router, 'navigate').and.resolveTo(true);
  return {
    fixture,
    component,
    httpMock,
    navigate,
    querySubject,
    toast,
    share,
    analytics,
  };
}

async function flushCore(
  httpMock: HttpTestingController,
  fixture: ComponentFixture<SessionsComponent>,
  options: {
    fail?: boolean;
    days?: DiaDaSemana[];
    event?: unknown;
  } = {}
): Promise<void> {
  const sessionsReq = httpMock.expectOne(SESSIONS_URL);
  const eventReq = httpMock.expectOne(EVENT_URL);
  const statesReq = httpMock.expectOne(STATES_URL);
  if (options.fail) {
    sessionsReq.flush('falha', { status: 503, statusText: 'Unavailable' });
    eventReq.flush('falha', { status: 503, statusText: 'Unavailable' });
    httpMock
      .expectOne(FALLBACK_EVENT_URL)
      .flush('falha', { status: 503, statusText: 'Unavailable' });
    statesReq.flush('falha', { status: 503, statusText: 'Unavailable' });
  } else {
    sessionsReq.flush(options.days ?? daysPayload);
    eventReq.flush(options.event ?? eventPayload);
    statesReq.flush(states);
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  await fixture.whenStable();
  fixture.detectChanges();
}

function priceRequests(httpMock: HttpTestingController): TestRequest[] {
  return httpMock.match((request) =>
    request.url.includes('/api1/v1/sessions/')
  );
}

function sessionIdFrom(request: TestRequest): string {
  return /\/sessions\/([^/]+)\//.exec(request.request.url)?.[1] ?? '';
}

function resolvePrice(
  request: TestRequest,
  price: number | null,
  failed = false
): void {
  if (failed) {
    request.flush('erro', { status: 500, statusText: 'Server Error' });
    return;
  }
  if (price === null) {
    request.flush({ default: [] });
    return;
  }
  request.flush({
    default: [
      {
        id: '1',
        name: 'Inteira',
        groupName: 'Inteira',
        price,
        service: 9,
        total: price + 9,
      },
      {
        id: '2',
        name: 'Meia',
        groupName: 'Meia',
        price: price / 2,
      },
    ],
  });
}

async function flushPrices(
  httpMock: HttpTestingController,
  fixture: ComponentFixture<SessionsComponent>,
  overrides: Record<string, number | null> = {},
  failures: string[] = [],
  matched?: TestRequest[]
): Promise<void> {
  const requests = matched ?? priceRequests(httpMock);
  for (const request of requests) {
    const id = sessionIdFrom(request);
    if (failures.includes(id)) {
      resolvePrice(request, null, true);
    } else {
      const price =
        overrides[id] ?? priceTable[id] ?? 40;
      resolvePrice(request, price);
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  await fixture.whenStable();
  fixture.detectChanges();
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 80));
}

describe('SessionsComponent', () => {
  let fixture: ComponentFixture<SessionsComponent> | null = null;
  let httpMock: HttpTestingController;
  let context: SetupResult;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    httpMock?.verify();
    fixture?.destroy();
    fixture = null;
    localStorage.clear();
    document.head
      .querySelectorAll('link[rel="canonical"], #app-jsonld')
      .forEach((element) => element.remove());
    TestBed.resetTestingModule();
  });

  async function create(options: SetupOptions = {}): Promise<SetupResult> {
    context = await setup(options);
    fixture = context.fixture;
    httpMock = context.httpMock;
    fixture.detectChanges();
    return context;
  }

  it('loads URL filters, resolves the city, applies filters and loads only filtered prices', async () => {
    const query = {
      dia: '2099-12-27',
      cinema: 't1',
      horario: 'from',
      de: '14:00',
      idioma: 'legendado',
      formato: '3d',
      ordem: 'horario',
      agora: '1',
      sessao: 's1',
    };
    const created = await create({ query });
    await flushCore(httpMock, fixture!);

    const instance = created.component as any;
    expect(instance.filters()).toEqual({
      day: '2099-12-27',
      theater: 't1',
      timeMode: 'from',
      timeStart: '14:00',
      timeEnd: '',
      language: 'legendado',
      format: '3d',
      sort: 'horario',
      fromNow: true,
      showAll: false,
    });
    expect(instance.cityResolved().name).toBe('São Paulo');
    expect(instance.cityTimeZone()).toBe('America/Sao_Paulo');
    expect(instance.filteredSessions().map((session: any) => session.id)).toEqual(['s1']);
    expect(instance.highlightSessionId()).toBe('s1');
    expect(instance.theaters().length).toBe(2);
    expect(instance.languageOptions().map((option: any) => option.value)).toEqual([
      'dublado',
      'legendado',
    ]);
    expect(instance.formatOptions().map((option: any) => option.value)).toEqual([
      '3d',
      'imax',
    ]);

    const requests = priceRequests(httpMock);
    expect(requests.map(sessionIdFrom)).toEqual(['s1']);
    await flushPrices(httpMock, fixture!, {}, [], requests);
    expect(fixture!.nativeElement.textContent).toContain('Filme Teste');
    expect(fixture!.nativeElement.textContent).toContain('Cinema Alfa');
    expect(
      fixture!.nativeElement
        .querySelector('#session-s1')
        ?.classList.contains('ring-primary')
    ).toBeTrue();
    await settle();
  });

  it('shows only cheapest candidates by default, computes highlights/savings and toggles show all', async () => {
    const created = await create();
    await flushCore(httpMock, fixture!);

    const initialRequests = priceRequests(httpMock);
    expect(initialRequests.map(sessionIdFrom).sort()).toEqual(['s1', 's3', 's5']);
    await flushPrices(httpMock, fixture!, {}, [], initialRequests);

    const instance = created.component as any;
    expect(instance.todasSessoes().length).toBe(4);
    expect(instance.filteredSessions().map((session: any) => session.id)).toEqual([
      's5',
      's3',
      's1',
    ]);
    expect(Array.from(instance.cheapestIds())).toEqual(['s5']);
    expect(instance.cheapestSummaryText()).toMatch(/Menor preço: R\$\s15,00/);
    expect(instance.cheapestSummaryText()).toMatch(/R\$\s5,00/);
    expect(fixture!.nativeElement.textContent).toContain('Mais barato');
    expect(fixture!.nativeElement.textContent).toContain('Valor de bilheteria/totem, sem taxa de serviço.');
    expect(fixture!.nativeElement.textContent).not.toContain('R$ 59,00');
    expect(
      fixture!.nativeElement
        .querySelector('#session-s1 a.btn-primary')
        ?.getAttribute('href')
    ).toBe('https://checkout.example/s1');
    expect(fixture!.nativeElement.textContent).toContain('Ver no mapa');

    const showAll = Array.from(
      fixture!.nativeElement.querySelectorAll('button')
    ).find((button) =>
      (button as HTMLButtonElement).textContent?.includes('Mostrar todas as sessões')
    ) as HTMLButtonElement;
    showAll.click();
    fixture!.detectChanges();

    expect(instance.filters().showAll).toBeTrue();
    expect(instance.filteredSessions().length).toBe(4);
    expect(created.navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: { todas: '1' },
        replaceUrl: true,
      })
    );
    const extraRequests = priceRequests(httpMock);
    expect(extraRequests.map(sessionIdFrom)).toEqual(['s2']);
    await flushPrices(httpMock, fixture!, { s2: 50 }, [], extraRequests);
    expect(instance.filteredSessions().map((session: any) => session.id)).toEqual([
      's5',
      's3',
      's1',
      's2',
    ]);
    expect(created.analytics.track).toHaveBeenCalledWith('show_all_sessions', {
      total: 4,
    });

    instance.toggleShowAll();
    fixture!.detectChanges();
    expect(instance.filters().showAll).toBeFalse();
    expect(instance.filteredSessions().map((session: any) => session.id)).toEqual([
      's5',
      's3',
      's1',
    ]);
  });

  it('syncs toolbar filter changes to URL and updates results without redundant price calls', async () => {
    const created = await create();
    await flushCore(httpMock, fixture!);
    await flushPrices(httpMock, fixture!);
    const instance = created.component as any;

    instance.onSortChange({ target: { value: 'horario' } });
    fixture!.detectChanges();
    expect(instance.filters().sort).toBe('horario');
    expect(instance.filteredSessions().map((session: any) => session.id)).toEqual([
      's5',
      's1',
      's3',
    ]);
    expect(created.navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: { ordem: 'horario' },
      })
    );
    expect(priceRequests(httpMock).length).toBe(0);

    instance.onTheaterChange({ target: { value: 't2' } });
    instance.onLanguageChange({ target: { value: 'legendado' } });
    instance.onFormatChange({ target: { value: 'imax' } });
    fixture!.detectChanges();
    expect(instance.filters()).toEqual(
      jasmine.objectContaining({
        theater: 't2',
        language: 'legendado',
        format: 'imax',
      })
    );
    expect(instance.filteredSessions().map((session: any) => session.id)).toEqual([
      's3',
    ]);
    expect(created.navigate.calls.mostRecent().args[1].queryParams).toEqual({
      cinema: 't2',
      idioma: 'legendado',
      formato: 'imax',
      ordem: 'horario',
    });
    expect(priceRequests(httpMock).length).toBe(0);

    instance.onFormatChange({ target: { value: '3d' } });
    fixture!.detectChanges();
    expect(instance.filteredSessions().length).toBe(0);
    expect(fixture!.nativeElement.textContent).toContain(
      'Nenhuma sessão encontrada para este filtro.'
    );

    instance.onFormatChange({ target: { value: 'imax' } });
    instance.onTimeModeChange({ target: { value: 'from' } });
    instance.onTimeStartChange({ target: { value: '15:00' } });
    instance.onFromNowChange({ target: { checked: true } });
    fixture!.detectChanges();
    expect(instance.filters().timeMode).toBe('from');
    expect(instance.filters().timeStart).toBe('15:00');
    expect(instance.filters().fromNow).toBeTrue();
    expect(created.navigate.calls.mostRecent().args[1].queryParams).toEqual(
      jasmine.objectContaining({
        cinema: 't2',
        horario: 'from',
        de: '15:00',
        agora: '1',
        idioma: 'legendado',
        formato: 'imax',
        ordem: 'horario',
      })
    );

    instance.resetFilters();
    fixture!.detectChanges();
    expect(instance.filters()).toEqual(
      jasmine.objectContaining({
        day: null,
        theater: null,
        timeMode: 'none',
        language: '',
        format: '',
        sort: 'preco',
        fromNow: false,
        showAll: false,
      })
    );
    expect(created.navigate.calls.mostRecent().args[1].queryParams).toEqual({});
    expect(created.analytics.track).toHaveBeenCalledWith('filters_cleared');
    expect(priceRequests(httpMock).length).toBe(0);
  });

  it('reacts to URL query updates and preserves the sessao highlight when syncing filters', async () => {
    const created = await create({ query: { sessao: 's1' } });
    await flushCore(httpMock, fixture!);
    await flushPrices(httpMock, fixture!);
    const instance = created.component as any;

    created.querySubject.next(
      mapOf({ dia: '2099-12-27', cinema: 't2', sessao: 's1' })
    );
    fixture!.detectChanges();
    expect(instance.filters().day).toBe('2099-12-27');
    expect(instance.filters().theater).toBe('t2');
    expect(instance.filteredSessions().map((session: any) => session.id)).toEqual([
      's3',
    ]);

    instance.onSortChange({ target: { value: 'preco' } });
    fixture!.detectChanges();
    expect(created.navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: {
          dia: '2099-12-27',
          cinema: 't2',
          sessao: 's1',
        },
      })
    );
  });

  it('shows error state, retries when back online and can retry a single failed price', async () => {
    const created = await create();
    await flushCore(httpMock, fixture!);
    await flushPrices(httpMock, fixture!, {}, ['s3']);

    const instance = created.component as any;
    expect(
      instance.todasSessoes().find((session: any) => session.id === 's3')
        .priceStatus
    ).toBe('error');
    expect(fixture!.nativeElement.textContent).toContain(
      'Não foi possível carregar o preço'
    );
    expect(instance.cheapestSummaryText()).toMatch(/R\$\s15,00/);

    window.dispatchEvent(new Event('offline'));
    fixture!.detectChanges();
    expect(instance.online()).toBeFalse();
    expect(fixture!.nativeElement.textContent).toContain(
      'Preços indisponíveis sem conexão'
    );

    window.dispatchEvent(new Event('online'));
    fixture!.detectChanges();
    expect(instance.online()).toBeTrue();
    const autoRetry = priceRequests(httpMock);
    expect(autoRetry.map(sessionIdFrom)).toEqual(['s3']);
    await flushPrices(httpMock, fixture!, { s3: 20 }, [], autoRetry);
    expect(
      instance.todasSessoes().find((session: any) => session.id === 's3')
        .priceStatus
    ).toBe('loaded');

    instance.retrySession(
      instance.todasSessoes().find((session: any) => session.id === 's3')
    );
    fixture!.detectChanges();
    const retryRequests = priceRequests(httpMock);
    expect(retryRequests.map(sessionIdFrom)).toEqual(['s3']);
    expect(created.analytics.track).toHaveBeenCalledWith('price_retry', {
      eventId: '10',
    });
    await flushPrices(httpMock, fixture!, { s3: 18 }, [], retryRequests);
    expect(
      instance.todasSessoes().find((session: any) => session.id === 's3')
        .fullPrice
    ).toBe(18);
  });

  it('refreshes prices after clearing cache and guards mass refresh with confirm', async () => {
    const created = await create();
    await flushCore(httpMock, fixture!);
    await flushPrices(httpMock, fixture!);
    const instance = created.component as any;
    const confirm = spyOn(window, 'confirm').and.returnValue(true);

    instance.refreshPrices();
    fixture!.detectChanges();
    expect(confirm).not.toHaveBeenCalled();
    expect(created.analytics.track).toHaveBeenCalledWith('prices_refreshed', {
      total: 3,
    });
    const refreshed = priceRequests(httpMock);
    expect(refreshed.map(sessionIdFrom).sort()).toEqual(['s1', 's3', 's5']);
    await flushPrices(httpMock, fixture!, {}, [], refreshed);
  });

  it('cancels in-flight ticket requests on filter changes', async () => {
    const created = await create();
    await flushCore(httpMock, fixture!);
    const requests = priceRequests(httpMock);
    expect(requests.length).toBe(3);
    expect(requests.every((request) => !request.cancelled)).toBeTrue();

    const instance = created.component as any;
    instance.onTheaterChange({ target: { value: 't2' } });
    fixture!.detectChanges();

    expect(requests.every((request) => request.cancelled)).toBeTrue();
    expect(instance.filters().theater).toBe('t2');
    // O novo filtro só precisa do preço de s3; s1/s5 já não estavam carregados.
    const newRequests = priceRequests(httpMock);
    expect(newRequests.map(sessionIdFrom)).toEqual(['s3']);
    await flushPrices(httpMock, fixture!, { s3: 20 }, [], newRequests);
  });

  it('caps concurrent price requests at 8', async () => {
    const manySessions = Array.from({ length: 10 }, (_, index) => ({
      id: `m${index}`,
      defaultSector: `sec${index}`,
      enabled: true,
      siteURL: `https://checkout.example/m${index}`,
      types: [{ name: 'Dublado', alias: 'DUB', display: true }],
      date: {
        localDate: `2099-12-27T${String(10 + index).padStart(2, '0')}:00:00-03:00`,
        hour: `${String(10 + index).padStart(2, '0')}:00`,
        dayOfWeek: 'sábado',
        dayAndMonth: '27/12',
      },
    }));
    const manyDays: DiaDaSemana[] = [
      {
        date: '2099-12-27',
        dateFormatted: '27/12',
        dayOfWeek: 'sábado',
        theaters: [
          {
            id: 't1',
            name: 'Cinema Alfa',
            rooms: [{ name: 'Sala 1', sessions: manySessions }],
          },
        ],
      },
    ];
    const created = await create({ query: { todas: '1' }, days: manyDays });
    await flushCore(httpMock, fixture!, { days: manyDays });

    const instance = created.component as any;
    expect(instance.filteredSessions().length).toBe(10);
    const firstBatch = priceRequests(httpMock);
    expect(firstBatch.length).toBe(8);
    expect(instance.priceProgress()).toEqual({ done: 0, total: 10 });

    resolvePrice(firstBatch[0], 10);
    await fixture!.whenStable();
    const eighth = priceRequests(httpMock);
    expect(eighth.map(sessionIdFrom)).toEqual(['m8']);
    resolvePrice(firstBatch[1], 10);
    await fixture!.whenStable();
    const ninth = priceRequests(httpMock);
    expect(ninth.map(sessionIdFrom)).toEqual(['m9']);

    for (const request of [...firstBatch.slice(2), ...eighth, ...ninth]) {
      resolvePrice(request, 10);
    }
    await fixture!.whenStable();
    fixture!.detectChanges();
    expect(instance.priceProgress()).toEqual({ done: 10, total: 10 });
    expect(instance.loadingPrices()).toBeFalse();
    expect(instance.cheapestIds().size).toBe(10);
  });

  it('falls back to cached sessions, event and city when offline', async () => {
    const created = await create({ cache: true });
    await flushCore(httpMock, fixture!, { fail: true });

    const instance = created.component as any;
    expect(instance.error()).toBeNull();
    expect(instance.staleAt()).not.toBeNull();
    expect(instance.todasSessoes().length).toBe(4);
    expect(instance.nomeFilme()).toBe('Filme Teste');
    expect(instance.cityResolved().name).toBe('São Paulo');
    expect(fixture!.nativeElement.textContent).toContain(
      'Sem conexão — mostrando sessões salvas em'
    );

    const offlinePrices = priceRequests(httpMock);
    expect(offlinePrices.length).toBe(3);
    window.dispatchEvent(new Event('offline'));
    for (const request of offlinePrices) {
      request.flush('offline', { status: 0, statusText: 'Unknown Error' });
    }
    await fixture!.whenStable();
    fixture!.detectChanges();
    expect(fixture!.nativeElement.textContent).toContain(
      'Preços indisponíveis sem conexão'
    );
  });

  it('shows a friendly error when sessions fail without cache', async () => {
    await create();
    await flushCore(httpMock, fixture!, { fail: true });
    expect(fixture!.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Tentar novamente'
    );
    expect(fixture!.nativeElement.textContent).toContain(
      'Não foi possível carregar as sessões deste filme.'
    );
  });

  it('builds maps/waze/share links and toggles favorites and page sharing', async () => {
    const created = await create();
    await flushCore(httpMock, fixture!);
    await flushPrices(httpMock, fixture!);
    const instance = created.component as any;
    const session = instance.todasSessoes().find((item: any) => item.id === 's1');

    expect(instance.mapsUrlFor(session)).toContain(
      'https://www.google.com/maps/search/?api=1&query='
    );
    expect(instance.mapsUrlFor(session)).toContain('Cinema%20Alfa');
    expect(instance.wazeUrlFor(session)).toContain('ll=-23.55%2C-46.63');
    const shareUrl = instance.sessionShareUrl(session);
    expect(shareUrl).toContain('/filmes/1/sessoes/10/filme-teste?');
    expect(shareUrl).toContain('dia=2099-12-27');
    expect(shareUrl).toContain('cinema=t1');
    expect(shareUrl).toContain('sessao=s1');

    instance.toggleFavorite();
    fixture!.detectChanges();
    const watchlist = TestBed.inject(WatchlistService);
    expect(watchlist.has('1', '10')).toBeTrue();
    expect(created.toast.success).toHaveBeenCalledWith(
      '"Filme Teste" adicionado aos favoritos.'
    );

    await instance.sharePage();
    expect(created.share.share).toHaveBeenCalled();
    expect(created.toast.success).toHaveBeenCalledWith('Link copiado.');
    expect(created.analytics.track).toHaveBeenCalledWith('share_clicked', {
      scope: 'page',
      result: 'copied',
    });
    expect(instance.detailsData().title).toBe('Filme Teste');
    expect(instance.durationMinutes()).toBe(100);
  });
});
