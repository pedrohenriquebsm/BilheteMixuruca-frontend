import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';

import {
  SessionService,
  readCachedSessions,
  sessionsCacheKey,
} from './session.service';

describe('SessionService', () => {
  let service: SessionService;
  let httpMock: HttpTestingController;
  const sessionsUrl = (city: string, movie: string) =>
    `${environment.BACKEND_URL}/api0/v0/sessions/city/${city}/event/${movie}/partnership/home`;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SessionService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return an empty list without city or movie', (done) => {
    service.getAllSessions(null, null).subscribe((sessions) => {
      expect(sessions).toEqual([]);
      done();
    });
  });

  it('caches successful session payloads persistently', () => {
    const payload = [
      {
        date: '2026-12-27',
        dateFormatted: '27/12',
        dayOfWeek: 'domingo',
        theaters: [],
      },
    ];
    let result: unknown = null;
    service.getAllSessions('1', '2').subscribe((days) => (result = days));
    httpMock.expectOne(sessionsUrl('1', '2')).flush(payload);

    expect(result).toEqual(payload);
    expect(sessionsCacheKey('1', '2')).toBe('bm:cache:sessions:1:2');
    expect(readCachedSessions('1', '2')?.data).toEqual(payload as never);
    expect(JSON.parse(localStorage.getItem('bm:cache:sessions:1:2') ?? '{}')).toEqual(
      jasmine.objectContaining({ data: payload })
    );
  });

  it('handles 204 No Content as an empty list and stores it', (done) => {
    service.getAllSessions('1', '2').subscribe((days) => {
      expect(days).toEqual([]);
      expect(readCachedSessions('1', '2')?.data).toEqual([]);
      done();
    });
    httpMock.expectOne(sessionsUrl('1', '2')).flush(null);
  });

  it('maps 404 and offline network errors to friendly messages', () => {
    let notFound: unknown;
    service.getAllSessions('1', '2').subscribe({
      error: (error) => (notFound = error),
    });
    httpMock
      .expectOne(sessionsUrl('1', '2'))
      .flush('', { status: 404, statusText: 'Not Found' });
    expect((notFound as Error).message).toContain('não encontrado');

    let offline: unknown;
    service.getAllSessions('1', '3').subscribe({
      error: (error) => (offline = error),
    });
    httpMock
      .expectOne(sessionsUrl('1', '3'))
      .error(new ProgressEvent('error'));
    expect((offline as Error).message).toContain('conectar ao servidor');
  });

  it('loads event by id and falls back to urlKey when needed', () => {
    let event: unknown;
    service.getEvent('2', 'filme-a').subscribe((value) => (event = value));
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api0/v0/events/2/partnership/home`
      )
      .flush('falha', { status: 500, statusText: 'Error' });
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api0/v0/events/url-key/filme-a/partnership/home`
      )
      .flush({ id: '2', title: 'Filme A' });

    expect(event).toEqual({ id: '2', title: 'Filme A' } as never);
  });

  it('uses urlKey alone when idMovie is missing', (done) => {
    service.getEvent('', 'filme-b').subscribe((value) => {
      expect(value).toEqual({ id: '3', title: 'Filme B' } as never);
      done();
    });
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api0/v0/events/url-key/filme-b/partnership/home`
      )
      .flush({ id: '3', title: 'Filme B' });
  });

  it('returns an empty list when getEvent has no identifiers', (done) => {
    service.getEvent('', '').subscribe((value) => {
      expect(value).toBeNull();
      done();
    });
  });
});
