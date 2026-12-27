import { TestBed } from '@angular/core/testing';

import { SelectedCity, SelectedCityService } from './selected-city.service';

function city(id: string, name = `Cidade ${id}`): SelectedCity {
  return { id, name, uf: 'SP', state: 'São Paulo', urlKey: `cidade-${id}` };
}

describe('SelectedCityService', () => {
  let service: SelectedCityService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(SelectedCityService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('stores the selected city and recent list without duplicates', () => {
    service.select(city('1'));
    service.select(city('2'));
    service.select(city('1'));

    expect(service.selected()?.id).toBe('1');
    expect(service.recent().map((item) => item.id)).toEqual(['1', '2']);
    expect(service.findByKey('1')?.name).toBe('Cidade 1');
    expect(service.findByKey('cidade-2')?.id).toBe('2');
    expect(service.findByKey('inexistente')).toBeNull();
  });

  it('caps recent cities at five and removes a city', () => {
    for (let i = 1; i <= 7; i++) {
      service.select(city(String(i)));
    }
    expect(service.recent().map((item) => item.id)).toEqual(['7', '6', '5', '4', '3']);

    service.removeRecent('6');
    expect(service.recent().map((item) => item.id)).toEqual(['7', '5', '4', '3']);
  });

  it('syncs selected and recent data from cross-tab storage events', () => {
    const stored = city('9', 'Nova Cidade');
    localStorage.setItem('bm:selectedCity', JSON.stringify(stored));
    window.dispatchEvent(new StorageEvent('storage', { key: 'bm:selectedCity' }));
    expect(service.selected()?.id).toBe('9');

    localStorage.setItem('bm:recentCities', JSON.stringify([stored]));
    window.dispatchEvent(new StorageEvent('storage', { key: 'bm:recentCities' }));
    expect(service.recent().map((item) => item.id)).toEqual(['9']);
  });

  it('ignores invalid stored data', () => {
    localStorage.setItem('bm:selectedCity', '{"id":123}');
    const fresh = TestBed.runInInjectionContext(() => new SelectedCityService());
    expect(fresh.selected()).toBeNull();
  });
});
