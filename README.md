# Bilhete Mixuruca

Aplicação Angular 21 (standalone, zoneless + signals, Tailwind CSS v4 + DaisyUI)
para encontrar sessões de cinema com preços de bilheteria. É uma SPA estática
publicada no Cloudflare Pages, com Cloudflare Pages Functions para metadados de
crawlers e um Cloudflare Worker como proxy/cache da API do Ingresso e backend de
alertas de preço.

## Preços

Os preços exibidos são os valores de **bilheteria/totem, sem a taxa de serviço** do
checkout online. O app usa `ticket.price` (nunca `ticket.total`/`service`) e nunca
renderiza `session.price` (`priceHint`) como preço: ele serve apenas para ordenar
candidatos antes de consultar os tickets.

## Funcionalidades

- **Escolha de cidade:** estado e cidade com busca acessível (combobox), cidades
  recentes e "Usar minha localização" (geolocalização processada apenas no
  dispositivo, sem enviar coordenadas). Usa dados locais em cache quando offline.
- **Filmes:** abas Em cartaz / Em breve / Pré-venda, busca por título, detalhes do
  filme em diálogo acessível, coração de favoritos e estado "sem sessões" com
  fallback para dados em cache.
- **Sessões:** filtros sincronizados na URL (`dia`, `cinema`, `horario`, `de`,
  `ate`, `idioma`, `formato`, `ordem`, `agora`, `todas`, `sessao`), ordenação por
  preço/horário/cinema, filtro "a partir de agora" no fuso da cidade, horários de
  meia-noite, estados de preço com nova tentativa, destaque de meia-entrada,
  endereço/mapa/Waze, compartilhamento, download `.ics` e Google Calendar.
- **Performance de preços:** carrega por padrão apenas candidatos mais baratos por
  cinema/dia; "Mostrar todas as sessões" é opt-in (`todas=1`), concorrência máxima
  de 8 requisições e cancelamento ao mudar filtros/rota.
- **Favoritos e alertas:** filmes salvos localmente, menor preço observado, aviso
  in-app de queda de preço e, opcionalmente, Web Push quando `VAPID_PUBLIC_KEY`
  está configurada.
- **PWA:** service worker Angular para assets, atualização com aviso, convite de
  instalação, banner offline e caches locais com TTL para catálogo/estados/sessões
  (preços não são servidos do cache offline).
- **SEO e compartilhamento:** metadados no cliente e injeção no edge por Pages
  Functions para crawlers (títulos, descrição, Open Graph/Twitter, JSON-LD,
  canonical), sitemap, `robots.txt`, `llms.txt`, `ard.json` e manifest PWA.
- **Privacidade/LGPD:** banner de consentimento, página `/privacidade`, analytics
  opcional (Plausible ou script compatível) e monitoramento de erros opcional
  somente após consentimento.
- **Acessibilidade e tema:** link "Pular para o conteúdo", anúncio de rotas,
  diálogos nativos com restauração de foco, suporte a `prefers-reduced-motion`,
  foco visível e tema Sistema/Claro/Escuro persistido em `bm:theme` sem flash.

## Requisitos e comandos

Requisitos: Node.js 20+ (testado com Node 26), npm e Chrome/Chromium para testes.

```bash
npm install
npm start                 # servidor de desenvolvimento (ng serve)
npm run build             # gera src/environments/environment.ts, build de produção e index.html
npm test                  # testes em modo watch
npm run test:ci           # testes uma vez em ChromeHeadless
CHROME_BIN=/caminho/chrome npm run test:ci
```

Em ambientes sem sandbox do Chrome (ex.: container), aponte `CHROME_BIN` para um
wrapper que acrescente `--no-sandbox`.

O build estático fica em `dist/bilhete-mixuruca/browser`; `npm run build` executa
`set-env.js`, `ng build` e `copy-index.mjs` (copia `index.csr.html` para
`index.html`). O orçamento de bundle inicial é 360 kB (aviso) / 450 kB (erro) e
os estilos de componente 4 kB / 8 kB; o CSS do DaisyUI inclui somente os
componentes usados em `src/styles.css` (ao adicionar outro componente DaisyUI,
inclua-o na lista `include`, senão a classe não será gerada).

## Variáveis de ambiente do build

Definidas no ambiente antes de `npm run build`; `set-env.js` gera
`src/environments/environment.ts` (em desenvolvimento, edite/ajuste as variáveis
quando necessário). Todas têm valor padrão vazio e recursos associados ficam
desativados sem elas.

| Variável | Uso |
| --- | --- |
| `BACKEND_URL` | URL do Worker proxy/cache da API (ex.: `https://bilhetemixuruca.20221002800645.workers.dev`). Em produção, precisa estar definida no build; vazia, as chamadas usam caminhos relativos. |
| `ANALYTICS_DOMAIN` | Domínio do site no provedor de analytics (ex.: `bilhetemixuruca.pages.dev`). Vazio desativa analytics e o banner de consentimento. |
| `ANALYTICS_SCRIPT_SRC` | URL opcional do script compatível com Plausible. Padrão: `https://plausible.io/js/script.js`. |
| `VAPID_PUBLIC_KEY` | Chave pública VAPID (base64url, ponto não comprimido P-256 de 65 bytes). Vazia oculta os controles de notificações de preço. |
| `SENTRY_DSN` | DSN opcional do Sentry. O app envia um envelope HTTP mínimo (sem SDK) apenas após consentimento e em erro não tratado. |

### Analytics, Sentry e CSP

- `AnalyticsService` só injeta o script e envia eventos/página quando há
  `ANALYTICS_DOMAIN` **e** consentimento `granted` em `bm:consent`. Nunca envia
  coordenadas, buscas ou dados pessoais.
- `AppErrorHandler` registra o erro no console, envia `client_error` ao analytics
  consentido e, se `SENTRY_DSN` estiver configurado e houver consentimento,
  envia um envelope de erro com mensagem truncada (sem stack/URL completa) via
  `fetch`.
- `public/_headers` traz uma CSP em `Report-Only` (o build do Angular usa um
  `onload` inline na folha diferida). Antes de promovê-la para
  `Content-Security-Policy`, valide no DevTools e acrescente ao `script-src` /
  `connect-src` apenas as origens efetivamente configuradas de analytics e de
  erro, além do domínio do Worker. Por padrão, nenhuma origem de terceiros é
  liberada.

## Cloudflare Pages e Functions

O deploy é uma SPA estática (`outputMode: "static"`, sem SSR). As páginas
públicas continuam sendo servidas pelo `index.html`; as Functions só respondem a
rotas específicas e apenas injetam metadados quando o `User-Agent` é de crawler
(WhatsApp, Facebook, X/Twitter, Telegram, Slack, Discord, LinkedIn, Googlebot,
Bingbot etc.). Usuários normais recebem o shell estático.

- `functions/filmes/[idCity].ts`: metadados de filmes por cidade (`CollectionPage`
  + `City` em JSON-LD).
- `functions/filmes/[idCity]/sessoes/[idMovie]/[urlMovie].ts`: metadados do filme
  (`video.movie`, `Movie` em JSON-LD) usando eventos por id com fallback por
  `url-key`.
- `functions/sitemap.xml.ts`: sitemap com `/`, `/privacidade` e
  `/filmes/{idCity}` para todas as cidades, cache de 24 h.
- `functions/_shared/seo.ts`: cache edge (`caches.default`), escaping,
  truncamento, tags OG/Twitter/canonical/JSON-LD, fallback para o shell.

Variáveis de ambiente opcionais das Functions: `BACKEND_URL` (padrão:
`https://bilhetemixuruca.20221002800645.workers.dev`) ou `API_BASE_URL`. O
domínio canônico está em `public/robots.txt`, `public/llms.txt`, `public/ard.json`
e nos metadados; ao trocar de domínio, atualize esses arquivos e
`DEFAULT_SITE_ORIGIN` em `functions/_shared/seo.ts`.

Desenvolvimento local das Functions (requer Wrangler autenticado/configurado):

```bash
npm run build
npx wrangler pages dev dist/bilhete-mixuruca/browser
# em outro terminal:
curl -A "WhatsApp/2.23" http://localhost:8788/filmes/1
curl -A "WhatsApp/2.23" http://localhost:8788/filmes/1/sessoes/ID/url-key
curl http://localhost:8788/sitemap.xml
curl -A "Mozilla/5.0" -I http://localhost:8788/filmes/1   # shell estático
```

Deploy no Cloudflare Pages: conecte o repositório ou use
`npx wrangler pages deploy dist/bilhete-mixuruca/browser` (as Functions em
`functions/` são detectadas e publicadas junto). Garanta que o `BACKEND_URL` do
build aponte para o Worker.

## Cloudflare Worker (proxy/cache + alertas)

O Worker está em `worker/src/index.js`, com configuração em
`worker/wrangler.toml`, e é documentado em detalhes em
[`docs/cloudflare-worker.md`](docs/cloudflare-worker.md). Ele mantém:

- proxy/cache de `/api0/*` e `/api1/*` com TTL por tipo de rota (tickets 10 min,
  sessões 5 min, carrossel/eventos 30 min, estados 12 h), usando Cache API e KV
  apenas para conteúdo longo;
- endpoints `/alerts/subscribe` (POST/DELETE) e `/alerts/unsubscribe` (POST de
  compatibilidade) para assinaturas Web Push;
- Cron Trigger diário (`0 12 * * *` UTC = 09:00 em Brasília) que verifica os
  filmes favoritos, consulta o menor preço de bilheteria disponível e envia push
  quando o preço cai.

Configuração necessária para push (requer KV e segredos VAPID):

```bash
cd worker
npx wrangler kv namespace create KV      # copie o id para worker/wrangler.toml
npx wrangler secret put VAPID_PUBLIC_KEY   # mesma chave usada no build do frontend
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put VAPID_SUBJECT      # ex.: mailto:contato@seudominio.com
npx wrangler deploy
```

Sem `VAPID_PUBLIC_KEY` no build, o painel de notificações em `/favoritos` fica
oculto e o restante (favoritos, preço observado e aviso in-app) funciona
normalmente. Sem KV/segredos, o cron apenas registra aviso e não envia push. Teste
local do cron com `npx wrangler dev --test-scheduled` e
`curl "http://localhost:8787/__scheduled?cron=0+12+*+*+*"` (detalhes e checklist de
smoke em `docs/cloudflare-worker.md`).

## Privacidade e LGPD

- Dados no dispositivo: `bm:theme`, `bm:selectedCity`, `bm:recentCities`,
  `bm:watchlist`, `bm:consent`, caches `bm:cache:*` (com TTL; preços não são
  persistidos) e `bm:installDismissed`. A página `/privacidade` detalha cada chave,
  inclui direitos LGPD e permite alterar o consentimento de analytics a qualquer
  momento.
- Geolocalização é opcional, usada apenas no navegador para sugerir a cidade mais
  próxima usando `public/geo/br-cities.json`; as coordenadas nunca são enviadas
  ao Worker ou ao analytics.
- Notificações de preço são opt-in e armazenam no Worker apenas a assinatura push
  técnica, a lista de filmes favoritos e o último menor preço observado; o
  usuário pode desativar em `/favoritos`, o que remove a assinatura do servidor.

## Estrutura e notas

- `src/app/shared/services/`: serviços de dados, SEO, tema, analytics,
  consentimento, favoritos, push, instalação, atualização e acessibilidade.
- `src/app/shared/ui/` e `src/app/shared/_components/`: componentes reutilizáveis
  (toast, diálogo, combobox de cidade) e componentes de domínio.
- `src/app/shared/utils/`: storage seguro com TTL, datas/fusos, calendário,
  geolocalização, ordenação/filtros de sessões e utilitários de preço.
- `public/geo/br-cities.json`: coordenadas de 196 das 200 cidades retornadas pela
  API (usadas só para a sugestão por geolocalização; cidades sem coordenada
  continuam selecionáveis manualmente).
- `docs/api-notes.md`: achados das sondagens da API do Ingresso.
- `docs/cloudflare-worker.md`: proxy/cache, alertas, KV, cron e Web Push.
