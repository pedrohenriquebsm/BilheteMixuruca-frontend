import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { State } from '../interfaces/state.interface';
import { writeCache } from '../utils/storage';

/** Mesma chave lida pela Home para exibir dados salvos quando offline. */
export const STATES_CACHE_KEY = 'bm:cache:states';

@Injectable({
  providedIn: 'root',
})
export class EstadoService {
  private readonly url = environment.BACKEND_URL;
  private states$?: Observable<State[]>;

  constructor(private readonly http: HttpClient) {}

  getEstados(): Observable<State[]> {
    if (!this.states$) {
      this.states$ = this.http
        .get<State[] | null>(`${this.url}/api0/v0/states`)
        .pipe(
          map((response) => {
            const states = response ?? [];
            if (states.length > 0) {
              writeCache(STATES_CACHE_KEY, states);
            }
            return states;
          }),
          catchError((error: unknown) => {
            this.states$ = undefined;
            return throwError(
              () =>
                error instanceof Error
                  ? error
                  : new Error('Não foi possível carregar os estados.')
            );
          }),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }

    return this.states$;
  }
}
