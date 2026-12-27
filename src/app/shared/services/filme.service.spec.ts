import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { Filme } from '../interfaces/filme.interface';
import { CityCatalog } from './filme.service';

import {
  FilmeService,
  catalogCacheKey,
} from './filme.service';

describe('FilmeService', () => {
  let service: FilmeService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FilmeService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return an empty list without city', (done) => {
    service.getCartaz(null).subscribe((movies) => {
      expect(movies).toEqual([]);
      done();
    });
  });

  it('splits carousel into em cartaz, em breve and pré-venda', () => {
    const carousel: Filme[] = [
      {
        carouselSlug: 'em-cartaz',
        events: [
          { id: '1', title: 'Em Cartaz', type: 'Filme' },
          { id: '2', title: 'Outro tipo', type: 'Teatro' },
        ],
      },
      {
        carouselSlug: 'em-breve',
        events: [
          { id: '3', title: 'Em Breve', type: 'Filme', isComingSoon: true },
          { id: '4', title: 'Pré-venda', type: 'Filme', inPreSale: true },
        ],
      },
    ];

    let catalog: CityCatalog | null = null;
    service.getCatalog('1').subscribe((value) => (catalog = value));
    const req = httpMock.expectOne(
      `${environment.BACKEND_URL}/api0/v0/carousel/1/partnership/home?carousels=em-cartaz,em-breve`
    );
    req.flush(carousel);

    const result = catalog as unknown as CityCatalog;
    expect(result.emCartaz.map((movie) => movie.id)).toEqual(['1']);
    expect(result.emBreve.map((movie) => movie.id)).toEqual(['3']);
    expect(result.preVenda.map((movie) => movie.id)).toEqual(['4']);
  });

  it('caches catalog observables per city and getCartaz reuses it', () => {
    const carousel: Filme[] = [
      {
        carouselSlug: 'em-cartaz',
        events: [{ id: '1', title: 'Em Cartaz', type: 'Filme' }],
      },
    ];

    service.getCatalog('1').subscribe();
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api0/v0/carousel/1/partnership/home?carousels=em-cartaz,em-breve`
      )
      .flush(carousel);

    let titles: string[] = [];
    service.getCartaz('1').subscribe((movies) => {
      titles = movies.map((movie) => movie.title ?? '');
    });
    httpMock.expectNone(
      `${environment.BACKEND_URL}/api0/v0/carousel/1/partnership/home?carousels=em-cartaz,em-breve`
    );
    expect(titles).toEqual(['Em Cartaz']);
  });

  it('falls back to /events/city when the carousel fails', () => {
    let catalog: CityCatalog | null = null;
    service.getCatalog('1').subscribe((value) => (catalog = value));
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api0/v0/carousel/1/partnership/home?carousels=em-cartaz,em-breve`
      )
      .flush('falha', { status: 500, statusText: 'Server Error' });

    const fallbackReq = httpMock.expectOne(
      `${environment.BACKEND_URL}/api0/v0/events/city/1/partnership/home`
    );
    fallbackReq.flush([
      { id: '1', title: 'Cartaz', type: 'Filme' },
      { id: '2', title: 'Breve', type: 'Filme', isComingSoon: true },
      { id: '3', title: 'Pre', type: 'Filme', inPreSale: true },
    ]);

    const result = catalog as unknown as CityCatalog;
    expect(result.emCartaz.map((movie) => movie.id)).toEqual(['1']);
    expect(result.emBreve.map((movie) => movie.id)).toEqual(['2']);
    expect(result.preVenda.map((movie) => movie.id)).toEqual(['3']);
  });

  it('does not cache total failure so retry calls the API again', () => {
    let error: unknown = null;
    service.getCatalog('1').subscribe({
      next: () => fail('should not succeed'),
      error: (err) => (error = err),
    });
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api0/v0/carousel/1/partnership/home?carousels=em-cartaz,em-breve`
      )
      .flush('falha', { status: 500, statusText: 'Server Error' });
    httpMock
      .expectOne(`${environment.BACKEND_URL}/api0/v0/events/city/1/partnership/home`)
      .flush('falha', { status: 503, statusText: 'Unavailable' });
    expect(error).toBeTruthy();

    service.getCatalog('1').subscribe();
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api0/v0/carousel/1/partnership/home?carousels=em-cartaz,em-breve`
      )
      .flush([{ carouselSlug: 'em-cartaz', events: [{ id: '9', title: 'Ok' }] }]);
  });

  it('persists the final catalog, including the fallback source', () => {
    service.getCatalog('7').subscribe();
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api0/v0/carousel/7/partnership/home?carousels=em-cartaz,em-breve`
      )
      .flush('falha', { status: 500, statusText: 'Server Error' });
    httpMock
      .expectOne(`${environment.BACKEND_URL}/api0/v0/events/city/7/partnership/home`)
      .flush([
        { id: '1', title: 'Cartaz', type: 'Filme' },
        { id: '2', title: 'Breve', type: 'Filme', isComingSoon: true },
      ]);

    const cached = JSON.parse(
      localStorage.getItem(catalogCacheKey('7')) ?? '{}'
    ) as { data?: { emCartaz?: Array<{ id: string }>; emBreve?: Array<{ id: string }> } };
    expect(cached.data?.emCartaz?.map((movie) => movie.id)).toEqual(['1']);
    expect(cached.data?.emBreve?.map((movie) => movie.id)).toEqual(['2']);
  });
});
