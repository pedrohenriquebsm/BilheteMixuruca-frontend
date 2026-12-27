# Notas da API do Ingresso e achados (Phase 0)

Sondagens feitas contra o Worker proxy (`https://bilhetemixuruca.20221002800645.workers.dev`)
e a API do Ingresso em 2026-12-27, e decisões tomadas a partir delas.

## `/api0/v0/states`

- Retorna um array de 27 estados com `name`, `uf` e `cities`.
- Cada cidade tem `id`, `name`, `uf`, `state`, `urlKey` e `timeZone`
  (ex.: `America/Sao_Paulo`, `America/Manaus`, `America/Rio_Branco`).
- **Total:** 200 cidades, todas com `timeZone`.
- **Coordenadas:** a resposta de estados/cidades não traz latitude/longitude.
  Por isso o app usa `public/geo/br-cities.json`, com coordenadas para 196 das
  200 cidades (correspondência por id/nome/UF). Cidades sem coordenada continuam
  selecionáveis pela busca; apenas não participam da sugestão automática por
  proximidade.
- O tempo padrão do app é `America/Sao_Paulo` (fallback quando a cidade não tem
  `timeZone` ou quando o dado vem de cache antigo). O fuso salvo em
  `bm:selectedCity` é usado nos filtros "a partir de agora", na exibição de
  horários e nos eventos de calendário.

Implicações no código:

- `src/app/shared/interfaces/city.interface.ts` inclui `timeZone`.
- `SelectedCityService` persiste `id`, `name`, `uf`, `state`, `urlKey` e
  `timeZone`; a Home usa o JSON geográfico apenas localmente (geolocalização
  nunca é enviada ao backend).
- `getStates` do Worker/Functions usa cache de 12 h.

## Catálogo e "Em breve" / "Pré-venda"

- Endpoint principal:
  `/api0/v0/carousel/{idCity}/partnership/home?carousels=em-cartaz,em-breve`.
- A resposta é uma lista de carrosséis; cada item tem `carouselSlug`
  (`em-cartaz`, `em-breve`, …) e `events`.
- O app identifica o carrossel de cartaz pelo slug `em-cartaz` (fallback para o
  primeiro carrossel que não seja `em-breve`) e o de próximos lançamentos pelo
  slug `em-breve`.
- Para `em-breve`, o campo `inPreSale === true` separa a aba **Pré-venda** dos
  demais títulos **Em breve**. Filmes são filtrados por `type === 'Filme'` ou
  `type` ausente; itens sem `type` são aceitos.
- Fallback: quando o carrossel falha ou vem sem filmes, o app chama
  `/api0/v0/events/city/{idCity}/partnership/home` (aceita tanto `{ items: [...] }`
  quanto array) e classifica por `isComingSoon`/`inPreSale`.
- Campos de evento mapeados/expostos na UI quando presentes:
  `id`, `title`, `originalTitle`, `urlKey`, `type`, `synopsis`, `contentRating`,
  `duration`, `releaseYear`, `countryOrigin`, `genres`, `cast`, `director`,
  `images` (`PosterPortrait`/`PosterHorizontal` preferenciais), `isPlaying`,
  `isComingSoon`, `inPreSale`, `isReexhibition`, `premiereDate`, `trailers`.
  A UI ocupa apenas os campos retornados pela API; seções vazias não são
  inventadas e não há dados mock em produção.
- Detalhe do filme: `/api0/v0/events/{idMovie}/partnership/home` com fallback
  `/api0/v0/events/url-key/{urlMovie}/partnership/home` (retorno pode ser objeto
  ou array; o app usa o primeiro item).

Implicações no código:

- `FilmeService.getCatalog(idCity)` centraliza carrossel + fallback e persiste o
  catálogo normalizado em `bm:cache:catalog:<idCity>` para uso offline.
- `FilmesComponent` exibe as abas Em cartaz / Em breve / Pré-venda somente com
  dados reais; `MovieDetailsComponent` mostra sinopse, classificação, duração,
  gêneros, elenco, direção, país e ano quando disponíveis.
- O catálogo em cache só é gravado quando há conteúdo, e falhas de rede não
  ficam em cache (permitindo "Tentar novamente").

## Sessões, cinemas e horários

- Endpoint de sessões:
  `/api0/v0/sessions/city/{idCity}/event/{idMovie}/partnership/home`.
- Retorno: array de dias (`date`, `dateFormatted`, `dayOfWeek`, `isToday`) com
  `theaters` → `rooms` → `sessions`.
- Dados de cinema confirmados no payload: `id`, `name`, `urlKey`, `siteURL`,
  `address`, `addressComplement`, `number`, `neighborhood`, `cityName`, `uf`,
  `geolocation: { lat, lng }`, `enabled`, `blockMessage`. O endereço é composto
  com os campos disponíveis e o mapa/Waze só é aberto quando `geolocation.lat` e
  `geolocation.lng` são números finitos.
- Dados de sessão: `id`, `enabled`, `defaultSector`, `siteURL`,
  `appCheckoutUrl`, `nationalSiteURL`, `types` (`{ name, alias, display }`),
  `type[]` (fallback), `date.localDate`, `date.hour`, `date.dayOfMonth`,
  `date.dayOfWeek`, `date.isToday`, `realDate`, `midnightMessage`,
  `blockMessage`, `price`. Sessões sem `defaultSector` não têm como consultar
  tickets e ficam com `priceStatus: 'unavailable'`.
- Idiomas são derivados dos rótulos de `types` (`dublado`, `legendado` ou
  `original`); formatos usam os mesmos rótulos (ex.: `2D`, `3D`, `IMAX`, ...).
- Sessões de meia-noite: quando `midnightMessage` existe ou
  `date.localDate` difere de `realDate.localDate`, a UI marca o horário e mostra
  o aviso.

Implicações no código:

- `mapSessions` normaliza dias/cinemas/salas/sessões em `SessionViewModel` e
  preserva `priceHint` apenas como heurística interna de candidatos.
- `SessionViewModel.priceStatus`: `idle | loading | loaded | error |
  unavailable`.
- O app persiste sessões em `bm:cache:sessions:*` para fallback offline, mas
  nunca exibe preço vindo do cache offline; preços só são mostrados após
  consultar tickets (`priceStatus: 'loaded'`).

## Tickets e preços (bilheteria, sem taxa)

- Endpoint de tickets:
  `/api1/v1/sessions/{sessionId}/sections/{sectionId}/tickets`.
- Resposta é uma lista de ingressos (ou objeto com `default` contendo a lista);
  cada ingresso tem `id`, `name`, `groupName`, `price`, `service`, `total`,
  `validation.typeKey` etc.
- **Invariante do produto:** a UI mostra apenas `ticket.price` (arredondado o
  necessário), isto é, o valor de bilheteria/totem **sem taxa de serviço**.
  Nunca são renderizados `ticket.total`, `ticket.service` ou `session.price`.
- A UI escolhe inteira quando disponível, com fallback para o menor ingresso
  publicado; meia-entrada fica destacada em um diálogo de ajuda quando presente.
- `TicketPriceService` limita concorrência a 8, cancela requisições em voo ao
  desmontar/trocar de filtros e não guarda respostas com erro no cache. O Worker
  cacheia tickets por 10 min (TTL curto para preço não ficar velho).

Implicações no código:

- `TicketPriceService` usa `shareReplay({ bufferSize: 1, refCount: true })` e
  mantém apenas respostas bem-sucedidas no cache de memória/sessão.
- `SessionsComponent` carrega por padrão poucos candidatos por cinema/dia; a
  opção "Mostrar todas as sessões" é explícita (`todas=1`) e o botão de nova
  tentativa refaz apenas preços em erro.

## Infraestrutura (Worker e Pages Functions)

- O repositório não continha o código do Worker antes desta implementação, só
  `docs/cloudflare-worker.md`. O Worker foi restaurado/ampliado em `worker/`
  com proxy/cache + endpoints `/alerts/*` + cron, documentado em
  `docs/cloudflare-worker.md`.
- O app continua estático no Cloudflare Pages; metadados dinâmicos para
  crawlers são feitos por Pages Functions (`functions/`) apenas para rotas de
  filmes/sessões e sitemap, sem SSR global.
- Verificação local de `wrangler pages dev` / `wrangler dev` depende de Wrangler
  e credenciais/ambiente não disponíveis neste container; os passos manuais e
  comandos de smoke estão no README e em `docs/cloudflare-worker.md`.
