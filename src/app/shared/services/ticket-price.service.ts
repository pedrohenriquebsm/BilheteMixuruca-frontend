import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { TicketsResponse } from '../interfaces/price.interface';
import {
  emptyTicketSelection,
  selectTicketPrices,
  TicketSelection,
} from '../utils/ingresso.utils';

@Injectable({
  providedIn: 'root',
})
export class TicketPriceService {
  private readonly cache = new Map<string, Observable<TicketSelection>>();
  private readonly url = environment.BACKEND_URL;

  constructor(private readonly http: HttpClient) {}

  /**
   * Busca os preços de bilheteria (sem taxa) de uma sessão.
   * O cache evita chamadas repetidas para a mesma sessão/setor.
   * Falhas de rede/HTTP são propagadas (e não cacheadas) para a UI oferecer
   * "Tentar novamente" em vez de mostrar "Preço indisponível".
   */
  getPrices(sessionId: string, sectionId: string | null): Observable<TicketSelection> {
    if (!sessionId || !sectionId) {
      return of(emptyTicketSelection());
    }

    const key = this.cacheKey(sessionId, sectionId);
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const request$ = this.http
      .get<TicketsResponse>(
        `${this.url}/api1/v1/sessions/${sessionId}/sections/${sectionId}/tickets`
      )
      .pipe(
        map((response) => selectTicketPrices(response)),
        catchError((error: unknown) => {
          // Não guarda falhas no cache: ao tentar novamente o pedido é refeito.
          this.cache.delete(key);
          return throwError(() => error);
        }),
        // `refCount: true` permite cancelar a requisição HTTP em andamento quando
        // não há mais assinantes (ex.: troca de filtro), sem perder o valor já
        // concluído no cache.
        shareReplay({ bufferSize: 1, refCount: true })
      );

    // Evita crescimento ilimitado ao navegar por várias cidades/filmes.
    if (this.cache.size >= 2000) {
      this.cache.clear();
    }

    this.cache.set(key, request$);
    return request$;
  }

  invalidate(sessionId: string, sectionId: string | null): void {
    if (!sessionId || !sectionId) {
      return;
    }
    this.cache.delete(this.cacheKey(sessionId, sectionId));
  }

  clearCache(): void {
    this.cache.clear();
  }

  private cacheKey(sessionId: string, sectionId: string): string {
    return `${sessionId}:${sectionId}`;
  }
}
