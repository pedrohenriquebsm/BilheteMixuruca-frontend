import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, switchMap } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Event } from '../interfaces/event.interface';
import { Filme } from '../interfaces/filme.interface';

@Injectable({
  providedIn: 'root',
})
export class FilmeService {
  private readonly url = environment.BACKEND_URL;
  private readonly cache = new Map<string, Observable<Event[]>>();

  constructor(private readonly http: HttpClient) {}

  getCartaz(idCity: string | null): Observable<Event[]> {
    if (!idCity) {
      return of([]);
    }

    const cached = this.cache.get(idCity);
    if (cached) {
      return cached;
    }

    const request$ = this.http
      .get<Filme[] | null>(
        `${this.url}/api0/v0/carousel/${idCity}/partnership/home?carousels=em-cartaz`
      )
      .pipe(
        map((response) => this.extractMovies(response)),
        switchMap((movies) =>
          movies.length > 0 ? of(movies) : this.getFallbackMovies(idCity)
        ),
        // Carrossel indisponível: tenta a lista de eventos da cidade.
        catchError(() => this.getFallbackMovies(idCity)),
        catchError(() => {
          // Falha de rede não fica cacheada, para o botão "Tentar novamente"
          // realmente refazer a busca.
          this.cache.delete(idCity);
          return of([]);
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );

    this.cache.set(idCity, request$);
    return request$;
  }

  private extractMovies(response: Filme[] | null): Event[] {
    const carousels = Array.isArray(response) ? response : [];
    const carousel =
      carousels.find((item) => item.carouselSlug === 'em-cartaz') ??
      carousels.find((item) => item.id === '2') ??
      carousels[0];

    return (carousel?.events ?? []).filter(
      (event) => !event.type || event.type === 'Filme'
    );
  }

  private getFallbackMovies(idCity: string): Observable<Event[]> {
    return this.http
      .get<{ items?: Event[] | null } | Event[] | null>(
        `${this.url}/api0/v0/events/city/${idCity}/partnership/home`
      )
      .pipe(
        map((response) => {
          const events = Array.isArray(response) ? response : response?.items ?? [];
          return events.filter((event) => !event.type || event.type === 'Filme');
        })
      );
  }
}
