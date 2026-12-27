import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./shared/pages/home/home.component').then(
        (m) => m.HomeComponent
      ),
  },
  {
    // Rotas secundárias carregadas sob demanda: mantém o bundle inicial pequeno.
    path: 'filmes/:idCity',
    loadComponent: () =>
      import('./shared/pages/filmes/filmes.component').then(
        (m) => m.FilmesComponent
      ),
  },
  {
    path: 'filmes/:idCity/sessoes/:idMovie/:urlMovie',
    loadComponent: () =>
      import('./shared/pages/sessions/sessions.component').then(
        (m) => m.SessionsComponent
      ),
  },
  {
    path: 'favoritos',
    loadComponent: () =>
      import('./shared/pages/favoritos/favoritos.component').then(
        (m) => m.FavoritosComponent
      ),
  },
  {
    path: 'privacidade',
    loadComponent: () =>
      import('./shared/pages/privacidade/privacidade.component').then(
        (m) => m.PrivacidadeComponent
      ),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
