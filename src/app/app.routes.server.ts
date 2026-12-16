import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * O app é publicado como SPA estática (Cloudflare Pages / http-server).
 * A renderização no servidor fica desativada para evitar chamadas de API
 * relativas durante o build/prerender.
 */
export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
