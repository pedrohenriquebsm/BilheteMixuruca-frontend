import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { State } from '../interfaces/state.interface';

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
          map((response) => response ?? []),
          catchError(() => {
            this.states$ = undefined;
            return throwError(
              () => new Error('Não foi possível carregar os estados.')
            );
          }),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }

    return this.states$;
  }
}
