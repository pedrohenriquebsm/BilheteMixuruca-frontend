import { TestBed } from '@angular/core/testing';

import { WatchlistInput, WatchlistService } from './watchlist.service';

const movie = (overrides: Partial<WatchlistInput> = {}): WatchlistInput => ({
  cityId: '1',
  cityName: 'São Paulo',
  eventId: '10',
  urlKey: 'filme-teste',
  title: 'Filme Teste',
  posterUrl: '/poster.svg',
  ...overrides,
});

describe('WatchlistService', () => {
  let service: WatchlistService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(WatchlistService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('adds and removes a movie per city/event key and persists', () => {
    expect(service.toggle(movie())).toBeTrue();
    expect(service.has('1', '10')).toBeTrue();
    expect(service.count()).toBe(1);
    expect(localStorage.getItem('bm:watchlist')).toContain('filme-teste');

    // Outra cidade com o mesmo filme é um favorito separado.
    expect(service.has('2', '10')).toBeFalse();

    expect(service.toggle(movie())).toBeFalse();
    expect(service.has('1', '10')).toBeFalse();
    expect(service.count()).toBe(0);
  });

  it('notifies only when the observed minimum price drops', () => {
    service.toggle(movie());

    expect(service.recordMinPrice('1', '10', 40, 1000)).toBeNull();
    expect(service.items()[0].lastSeenMinPrice).toBe(40);
    expect(service.items()[0].lastPriceCheckedAt).toBe(1000);

    // Preço maior não sobrescreve o menor histórico.
    expect(service.recordMinPrice('1', '10', 45, 2000)).toBeNull();
    expect(service.items()[0].lastSeenMinPrice).toBe(40);
    expect(service.items()[0].lastPriceCheckedAt).toBe(2000);

    const notice = service.recordMinPrice('1', '10', 32, 3000);
    expect(notice?.previousPrice).toBe(40);
    expect(notice?.newPrice).toBe(32);
    expect(service.items()[0].lastSeenMinPrice).toBe(32);
  });

  it('ignores invalid or absent items', () => {
    expect(service.recordMinPrice('1', '10', 30)).toBeNull();
    service.toggle(movie());
    expect(service.recordMinPrice('1', '10', null)).toBeNull();
    expect(service.recordMinPrice('1', '10', 0)).toBeNull();
    expect(service.recordMinPrice('1', '999', 30)).toBeNull();
  });

  it('syncs from another tab via storage event and clears list', () => {
    localStorage.setItem(
      'bm:watchlist',
      JSON.stringify([
        {
          ...movie({ eventId: '77' }),
          addedAt: 100,
          lastSeenMinPrice: 25,
          lastPriceCheckedAt: 200,
        },
      ])
    );
    window.dispatchEvent(new StorageEvent('storage', { key: 'bm:watchlist' }));
    expect(service.has('1', '77')).toBeTrue();
    expect(service.items()[0].lastSeenMinPrice).toBe(25);

    service.clear();
    expect(service.items()).toEqual([]);
  });
});
