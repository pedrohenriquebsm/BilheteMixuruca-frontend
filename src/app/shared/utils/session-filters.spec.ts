import { convertToParamMap } from '@angular/router';
import { SessionViewModel } from '../interfaces/sessionsPayload.interface';
import {
  DEFAULT_SESSION_FILTERS,
  SessionFilters,
  compareSessions,
  hasActiveSessionFilters,
  hasNonDefaultControls,
  parseSessionFilters,
  sessionFiltersToQuery,
  sessionMatchesFilters,
} from './session-filters';

function session(overrides: Partial<SessionViewModel> = {}): SessionViewModel {
  return {
    id: 's1',
    sectionId: 'sec1',
    theaterId: 't1',
    theaterName: 'Cinema A',
    theaterAddress: '',
    theaterSiteUrl: null,
    theaterLat: null,
    theaterLng: null,
    room: 'Sala 1',
    dateKey: '2026-12-27',
    dateFormatted: '27/12',
    dayOfWeek: 'domingo',
    isToday: false,
    time: '18:00',
    enabled: true,
    blockMessage: '',
    buyUrl: 'https://example.test/buy',
    types: ['Dublado', '3D'],
    language: 'Dublado',
    languageKind: 'dublado',
    isMidnight: false,
    midnightMessage: '',
    priceHint: null,
    fullPrice: 40,
    halfPrice: 20,
    fromPrice: 40,
    priceKind: 'inteira',
    priceLoaded: true,
    priceStatus: 'loaded',
    priceFetchedAt: Date.now(),
    ...overrides,
  };
}

describe('session-filters', () => {
  it('faz round-trip de todos os filtros e omite padrões', () => {
    const filters: SessionFilters = {
      day: '2026-12-27',
      theater: 't1',
      timeMode: 'between',
      timeStart: '14:00',
      timeEnd: '20:00',
      language: 'legendado',
      format: '3D',
      sort: 'horario',
      fromNow: true,
      showAll: true,
    };

    const query = sessionFiltersToQuery(filters);
    expect(query).toEqual({
      dia: '2026-12-27',
      cinema: 't1',
      horario: 'between',
      de: '14:00',
      ate: '20:00',
      idioma: 'legendado',
      formato: '3D',
      ordem: 'horario',
      agora: '1',
      todas: '1',
    });
    expect(parseSessionFilters(convertToParamMap(query))).toEqual(filters);
    expect(sessionFiltersToQuery(DEFAULT_SESSION_FILTERS)).toEqual({});
  });

  it('ignora valores malformados da URL', () => {
    const parsed = parseSessionFilters(
      convertToParamMap({
        dia: '27/12/2026',
        horario: 'invalido',
        de: '99:99',
        idioma: 'klingon',
        ordem: 'aleatoria',
        agora: 'true',
        todas: 'sim',
      })
    );

    expect(parsed).toEqual(DEFAULT_SESSION_FILTERS);
  });

  it('mantém intervalo só quando o modo é between', () => {
    const parsed = parseSessionFilters(
      convertToParamMap({ horario: 'from', de: '18:00', ate: '22:00' })
    );
    expect(parsed.timeMode).toBe('from');
    expect(parsed.timeStart).toBe('18:00');
    expect(parsed.timeEnd).toBe('');
  });

  it('aplica filtros de dia, cinema, horário, idioma e formato', () => {
    const base = session();
    expect(sessionMatchesFilters(base, { ...DEFAULT_SESSION_FILTERS, day: '2026-12-27' })).toBeTrue();
    expect(sessionMatchesFilters(base, { ...DEFAULT_SESSION_FILTERS, day: '2026-12-28' })).toBeFalse();
    expect(sessionMatchesFilters(base, { ...DEFAULT_SESSION_FILTERS, theater: 't1' })).toBeTrue();
    expect(sessionMatchesFilters(base, { ...DEFAULT_SESSION_FILTERS, theater: 't2' })).toBeFalse();

    expect(
      sessionMatchesFilters(base, {
        ...DEFAULT_SESSION_FILTERS,
        timeMode: 'from',
        timeStart: '18:00',
      })
    ).toBeTrue();
    expect(
      sessionMatchesFilters(base, {
        ...DEFAULT_SESSION_FILTERS,
        timeMode: 'before',
        timeStart: '18:00',
      })
    ).toBeFalse();
    expect(
      sessionMatchesFilters(base, {
        ...DEFAULT_SESSION_FILTERS,
        timeMode: 'exact',
        timeStart: '18:00',
      })
    ).toBeTrue();

    expect(
      sessionMatchesFilters(base, { ...DEFAULT_SESSION_FILTERS, language: 'dublado' })
    ).toBeTrue();
    expect(
      sessionMatchesFilters(base, { ...DEFAULT_SESSION_FILTERS, language: 'legendado' })
    ).toBeFalse();
    expect(
      sessionMatchesFilters(base, { ...DEFAULT_SESSION_FILTERS, format: '3d' })
    ).toBeTrue();
    expect(
      sessionMatchesFilters(base, { ...DEFAULT_SESSION_FILTERS, format: 'IMAX' })
    ).toBeFalse();
  });

  it('aplica filtro a partir de agora usando o fuso local', () => {
    const now = new Date('2026-12-27T20:00:00Z'); // 17:00 em São Paulo
    const future = session({ dateKey: '2026-12-27', time: '18:00' });
    const past = session({ id: 's2', dateKey: '2026-12-27', time: '16:00' });

    const filters = { ...DEFAULT_SESSION_FILTERS, fromNow: true };
    expect(sessionMatchesFilters(future, filters, 'America/Sao_Paulo', now)).toBeTrue();
    expect(sessionMatchesFilters(past, filters, 'America/Sao_Paulo', now)).toBeFalse();
  });

  it('diferencia filtros restritivos de outros controles', () => {
    expect(hasActiveSessionFilters(DEFAULT_SESSION_FILTERS)).toBeFalse();
    expect(hasNonDefaultControls(DEFAULT_SESSION_FILTERS)).toBeFalse();
    expect(
      hasActiveSessionFilters({ ...DEFAULT_SESSION_FILTERS, sort: 'horario' })
    ).toBeFalse();
    expect(
      hasNonDefaultControls({ ...DEFAULT_SESSION_FILTERS, sort: 'horario' })
    ).toBeTrue();
    expect(
      hasNonDefaultControls({ ...DEFAULT_SESSION_FILTERS, showAll: true })
    ).toBeTrue();
    expect(
      hasActiveSessionFilters({ ...DEFAULT_SESSION_FILTERS, showAll: true })
    ).toBeFalse();
    expect(
      hasActiveSessionFilters({ ...DEFAULT_SESSION_FILTERS, theater: 't1' })
    ).toBeTrue();
  });

  it('ordena por preço, horário e cinema, deixando esgotadas por último', () => {
    const cheap = session({ id: 'cheap', fullPrice: 25, fromPrice: 25, time: '20:00' });
    const expensive = session({ id: 'exp', fullPrice: 50, fromPrice: 50, time: '14:00' });
    const disabled = session({
      id: 'off',
      enabled: false,
      fullPrice: 10,
      fromPrice: 10,
      time: '10:00',
    });

    const byPrice = [expensive, disabled, cheap].sort((a, b) =>
      compareSessions(a, b, 'preco')
    );
    expect(byPrice.map((item) => item.id)).toEqual(['cheap', 'exp', 'off']);

    const byTime = [cheap, expensive, disabled].sort((a, b) =>
      compareSessions(a, b, 'horario')
    );
    expect(byTime.map((item) => item.id)).toEqual(['exp', 'cheap', 'off']);

    const theaterB = session({
      id: 'b',
      theaterName: 'Cinema B',
      fullPrice: 20,
      fromPrice: 20,
    });
    const byTheater = [theaterB, cheap, disabled].sort((a, b) =>
      compareSessions(a, b, 'cinema')
    );
    expect(byTheater.map((item) => item.id)).toEqual(['cheap', 'b', 'off']);
  });
});
