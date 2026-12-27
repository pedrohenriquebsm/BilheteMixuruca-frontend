import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Event } from '../interfaces/event.interface';
import { Filme } from '../interfaces/filme.interface';
import { writeCache } from '../utils/storage';

export function catalogCacheKey(idCity: string): string {
  return `bm:cache:catalog:${idCity}`;
}

export interface CityCatalog {
  emCartaz: Event[];
  emBreve: Event[];
  preVenda: Event[];
}

const EMPTY_CATALOG: CityCatalog = { emCartaz: [], emBreve: [], preVenda: [] };

@Injectable({
  providedIn: 'root',
})
export class FilmeService {
  private readonly url = environment.BACKEND_URL;
  private readonly cache = new Map<string, Observable<CityCatalog>>();

  constructor(private readonly http: HttpClient) {}

  /**
   * Catálogo da cidade: carrossel "em cartaz" + "em breve" (pré-venda e futuros).
   * Usa o endpoint `/events/city` como fallback quando o carrossel falha.
   */
  getCatalog(idCity: string | null): Observable<CityCatalog> {
    if (!idCity) {
      return of(EMPTY_CATALOG);
    }

    const cached = this.cache.get(idCity);
    if (cached) {
      return cached;
    }

    let request$!: Observable<CityCatalog>;

    request$ = this.http
      .get<Filme[] | null>(
        `${this.url}/api0/v0/carousel/${idCity}/partnership/home?carousels=em-cartaz,em-breve`
      )
      .pipe(
        map((response) => this.extractCatalog(response)),
        switchMap((catalog) =>
          catalog.emCartaz.length > 0 || catalog.emBreve.length > 0
            ? of(catalog)
            : this.getFallbackCatalog(idCity)
        ),
        // Carrossel indisponível: tenta a lista de eventos da cidade.
        catchError(() => this.getFallbackCatalog(idCity)),
        catchError((error: unknown) => {
          // Falha de rede não fica cacheada, para "Tentar novamente" refazer a busca.
          this.cache.delete(idCity);
          return throwError(() => error);
        }),
        tap((catalog) => {
          if (
            catalog.emCartaz.length > 0 ||
            catalog.emBreve.length > 0 ||
            catalog.preVenda.length > 0
          ) {
            writeCache(catalogCacheKey(idCity), catalog);
          }
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );

    this.cache.set(idCity, request$);
    return request$;
  }

  /** Compatibilidade: apenas os filmes em cartaz. */
  getCartaz(idCity: string | null): Observable<Event[]> {
    return this.getCatalog(idCity).pipe(map((catalog) => catalog.emCartaz));
  }

  private extractCatalog(response: Filme[] | null): CityCatalog {
    const carousels = Array.isArray(response) ? response : [];

    const findCarousel = (slug: string): Filme | undefined =>
      carousels.find((item) => item.carouselSlug === slug);

    const cartazCarousel =
      findCarousel('em-cartaz') ??
      carousels.find((item) => item.carouselSlug !== 'em-breve') ??
      carousels[0];
    const emBreveCarousel = findCarousel('em-breve');

    const emCartaz = this.filterMovies(cartazCarousel?.events ?? null);
    const upcoming = this.filterMovies(emBreveCarousel?.events ?? null);

    return {
      emCartaz,
      emBreve: upcoming.filter((event) => event.inPreSale !== true),
      preVenda: upcoming.filter((event) => event.inPreSale === true),
    };
  }

  private filterMovies(events: Event[] | null | undefined): Event[] {
    return (events ?? []).filter((event) => !event.type || event.type === 'Filme');
  }

  private getFallbackCatalog(idCity: string): Observable<CityCatalog> {
    return this.http
      .get<{ items?: Event[] | null } | Event[] | null>(
        `${this.url}/api0/v0/events/city/${idCity}/partnership/home`
      )
      .pipe(
        map((response) => {
          const events = Array.isArray(response) ? response : response?.items ?? [];
          const movies = this.filterMovies(events);
          return {
            emCartaz: movies.filter(
              (event) => !event.isComingSoon && event.inPreSale !== true
            ),
            emBreve: movies.filter(
              (event) => event.isComingSoon === true && event.inPreSale !== true
            ),
            preVenda: movies.filter((event) => event.inPreSale === true),
          } satisfies CityCatalog;
        })
      );
  }
}
