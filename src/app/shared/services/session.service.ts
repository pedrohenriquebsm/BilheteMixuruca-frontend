import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { DiaDaSemana } from '../interfaces/diadasemana.interface';
import { Event } from '../interfaces/event.interface';
import { CachedValue, readCacheAnyAge, writeCache } from '../utils/storage';

export function sessionsCacheKey(idCity: string, idMovie: string): string {
  return `bm:cache:sessions:${idCity}:${idMovie}`;
}

export function readCachedSessions(
  idCity: string,
  idMovie: string
): CachedValue<DiaDaSemana[]> | null {
  return readCacheAnyAge<DiaDaSemana[]>(sessionsCacheKey(idCity, idMovie));
}

@Injectable({
  providedIn: 'root',
})
export class SessionService {
  private readonly url = environment.BACKEND_URL;

  constructor(private readonly http: HttpClient) {}

  getAllSessions(
    idCity: string | null,
    idMovie: string | null
  ): Observable<DiaDaSemana[]> {
    if (!idCity || !idMovie) {
      return of([]);
    }

    return this.http
      .get<DiaDaSemana[] | null>(
        `${this.url}/api0/v0/sessions/city/${idCity}/event/${idMovie}/partnership/home`
      )
      .pipe(
        // 204 No Content chega como corpo vazio.
        map((response) => {
          const days = response ?? [];
          if (idCity && idMovie) {
            writeCache(sessionsCacheKey(idCity, idMovie), days);
          }
          return days;
        }),
        catchError((error: unknown) => {
          if (error instanceof HttpErrorResponse) {
            if (error.status === 404) {
              return throwError(
                () => new Error('Filme ou cidade não encontrado.')
              );
            }
            if (error.status === 0) {
              return throwError(
                () =>
                  new Error(
                    'Não foi possível conectar ao servidor de ingressos. Verifique sua conexão.'
                  )
              );
            }
          }

          return throwError(
            () => new Error('Não foi possível carregar as sessões deste filme.')
          );
        })
      );
  }

  getEvent(idMovie: string | null, urlKey: string | null): Observable<Event | null> {
    if (!idMovie && !urlKey) {
      return of(null);
    }

    const byUrlKey$ = urlKey
      ? this.http
          .get<Event | null>(
            `${this.url}/api0/v0/events/url-key/${urlKey}/partnership/home`
          )
          .pipe(catchError(() => of(null)))
      : of(null);

    if (!idMovie) {
      return byUrlKey$;
    }

    return this.http
      .get<Event | null>(`${this.url}/api0/v0/events/${idMovie}/partnership/home`)
      .pipe(
        catchError(() => byUrlKey$),
        map((event) => event ?? null)
      );
  }
}
