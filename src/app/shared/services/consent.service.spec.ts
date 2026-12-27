import { TestBed } from '@angular/core/testing';

import { ConsentService } from './consent.service';

describe('ConsentService', () => {
  let service: ConsentService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(ConsentService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('starts undecided', () => {
    expect(service.status()).toBe('undecided');
    expect(service.decided()).toBeFalse();
    expect(service.analyticsAllowed()).toBeFalse();
  });

  it('persists granted/denied choices and resets', () => {
    service.setStatus('granted');
    expect(service.status()).toBe('granted');
    expect(service.decided()).toBeTrue();
    expect(service.analyticsAllowed()).toBeTrue();
    expect(localStorage.getItem('bm:consent')).toContain('granted');

    service.setStatus('denied');
    expect(service.status()).toBe('denied');
    expect(service.analyticsAllowed()).toBeFalse();

    service.reset();
    expect(service.status()).toBe('undecided');
    expect(service.decided()).toBeFalse();
  });

  it('rejects stored consent from an unknown version', () => {
    localStorage.setItem(
      'bm:consent',
      JSON.stringify({ status: 'granted', version: 99, updatedAt: 1 })
    );
    const fresh = TestBed.runInInjectionContext(() => new ConsentService());
    expect(fresh.status()).toBe('undecided');
  });
});
