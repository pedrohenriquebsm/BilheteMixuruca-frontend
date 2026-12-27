import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { State } from '../interfaces/state.interface';
import { readCacheAnyAge } from '../utils/storage';

import { EstadoService, STATES_CACHE_KEY } from './estado.service';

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

describe('EstadoService', () => {
  let service: EstadoService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EstadoService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('fetches states once, shares the response and persists a cache copy', () => {
    let first: State[] = [];
    let second: State[] = [];

    service.getEstados().subscribe((value) => (first = value));
    service.getEstados().subscribe((value) => (second = value));

    const req = httpMock.expectOne(`${environment.BACKEND_URL}/api0/v0/states`);
    req.flush(states);

    expect(first).toEqual(states);
    expect(second).toEqual(states);
    expect(readCacheAnyAge<State[]>(STATES_CACHE_KEY)?.data).toEqual(states);
  });

  it('handles empty response body as an empty list', (done) => {
    service.getEstados().subscribe((value) => {
      expect(value).toEqual([]);
      done();
    });
    const req = httpMock.expectOne(`${environment.BACKEND_URL}/api0/v0/states`);
    req.flush(null);
  });

  it('does not cache an errored request and allows retrying', () => {
    let error: unknown = null;
    service.getEstados().subscribe({
      next: () => fail('should not succeed'),
      error: (err) => (error = err),
    });
    httpMock
      .expectOne(`${environment.BACKEND_URL}/api0/v0/states`)
      .flush('falha', { status: 503, statusText: 'Unavailable' });
    expect(error).toBeInstanceOf(Error);
    expect(readCacheAnyAge(STATES_CACHE_KEY)).toBeNull();

    let retry: State[] = [];
    service.getEstados().subscribe((value) => (retry = value));
    httpMock.expectOne(`${environment.BACKEND_URL}/api0/v0/states`).flush(states);
    expect(retry).toEqual(states);
  });
});
