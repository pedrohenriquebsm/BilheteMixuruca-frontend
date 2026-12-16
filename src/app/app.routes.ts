import { Routes } from '@angular/router';
import { HomeComponent } from './shared/pages/home/home.component';

export const routes: Routes = [
    {
        path: '',
        component: HomeComponent
    },
    {
        // Rotas secundárias carregadas sob demanda: mantém o bundle inicial pequeno.
        path: 'filmes/:idCity',
        loadComponent: () =>
            import('./shared/pages/filmes/filmes.component').then((m) => m.FilmesComponent)
    },
    {
        path: 'filmes/:idCity/sessoes/:idMovie/:urlMovie',
        loadComponent: () =>
            import('./shared/pages/sessions/sessions.component').then((m) => m.SessionsComponent)
    }
];
