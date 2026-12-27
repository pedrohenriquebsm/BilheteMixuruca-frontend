# Cloudflare Worker — proxy/cache da API e alertas de preço

Código-fonte: `worker/src/index.js` e `worker/wrangler.toml`.

O Worker tem duas responsabilidades:

1. Proxy/cache transparente para o frontend Angular: `/api0/*` →
   `https://api-content.ingresso.com/*` e `/api1/*` → `https://api.ingresso.com/*`.
2. Backend de assinaturas Web Push (`/alerts/subscribe` e
   `/alerts/subscribe` com DELETE) e verificação periódica de preços via Cron
   Trigger.

## Proxy/cache (`/api0/*`, `/api1/*`)

As URLs no Angular não mudam: continuam `${BACKEND_URL}/api0/...` e
`${BACKEND_URL}/api1/...`. O Worker repassa apenas GET (e OPTIONS para CORS),
descarta os headers do navegador e envia `Accept: application/json` à origem.

### TTL por rota

| Rota de destino | TTL | Cache API | KV (`env.KV`) |
| --- | --- | --- | --- |
| `/api1/v1/sessions/*/sections/*/tickets` | 10 min (600 s) | sim | não |
| `/api0/v0/sessions/*` | 5 min (300 s) | sim | não |
| `/api0/v0/carousel/*` | 30 min (1800 s) | sim | sim (TTL 1800 s) |
| `/api0/v0/events/*` | 30 min (1800 s) | sim | sim (TTL 1800 s) |
| demais (estados/cidades etc.) | 12 h (43200 s) | sim | sim |

- A **Cache API** (`caches.default`) é consultada antes do KV e da origem; cada
  data center tem seu próprio cache.
- O **KV** só é usado para conteúdo com TTL ≥ 30 min, reduzindo writes no plano
  free (1.000 writes/dia). Tickets e sessões nunca vão para o KV.
- Apenas respostas HTTP 200 são gravadas no cache; 204/404/erros não são
  armazenados.
- Erro de rede na origem retorna `502 {"error":"upstream_unavailable"}` com
  CORS.
- CORS: `Access-Control-Allow-Origin: *`, métodos `GET, OPTIONS`, headers
  `Content-Type, Authorization`; OPTIONS responde 204.
- O KV é opcional no proxy: sem `env.KV`, o Worker opera só com Cache API. Os
  alertas, porém, retornam `503 storage_unavailable` sem KV.

## Alertas de preço (`/alerts/*`)

Rotas tratadas antes do proxy, sempre com `Cache-Control: no-store` e CORS
`Access-Control-Allow-Origin: *` (métodos `POST, DELETE, OPTIONS`).

### `POST /alerts/subscribe`

Cria/atualiza uma assinatura. Corpo JSON:

```json
{
  "subscription": {
    "endpoint": "https://fcm.googleapis.com/fcm/send/...",
    "keys": { "p256dh": "...", "auth": "..." }
  },
  "watchlist": [
    {
      "cityId": "1",
      "eventId": "123",
      "urlKey": "nome-do-filme",
      "cityName": "São Paulo",
      "title": "Nome do Filme"
    }
  ]
}
```

Validações e limites:

- Corpo máximo: 16 KiB (rejeita por `Content-Length` ou tamanho do texto com
  `413 payload_too_large`); JSON inválido → `400 invalid_json`.
- `subscription.endpoint`: URL `https:` válida, até 2048 caracteres.
- `keys.p256dh` e `keys.auth`: strings não vazias (limites de 200 e 100
  caracteres). Caso contrário → `400 invalid_subscription`.
- `watchlist`: array obrigatório; até 50 itens válidos, deduplicados por
  `cityId:eventId`. `cityId`/`eventId` aceitam apenas `[0-9A-Za-z_-]+` (até 40
  caracteres); `urlKey` (160), `cityName` (80) e `title` (160) são opcionais e
  truncados. Array ausente/inválido → `400 invalid_watchlist`; itens inválidos
  são ignorados, podendo resultar em lista vazia.
- Resposta de sucesso: `200 {"ok":true}`.

A chave da assinatura é derivada de `SHA-256(subscription.endpoint)` em
hexadecimal. Uma nova subscrição para o mesmo endpoint preserva `createdAt`,
`lastNotifiedAt` e `lastPrices`, atualizando assinatura/watchlist (`updatedAt`).
Não há usuário/ID de conta nem cookies; o endpoint push funciona como
capacidade secreta. Se a lista de favoritos mudar, o cliente reenvia
`POST /alerts/subscribe` (`PushAlertsService.sync`).

### Cancelamento

- `DELETE /alerts/subscribe` com `{"endpoint":"https://..."}`.
- `POST /alerts/unsubscribe` com o mesmo corpo (compatibilidade).
- Valida o endpoint como `https:` e apaga a chave
  `alert:sub:<sha256(endpoint)>`; resposta `200 {"ok":true}` mesmo se a chave já
  não existir. Outros métodos → `405 method_not_allowed`.

## Schema no KV

Prefixo de assinaturas: `alert:sub:`.

```json
{
  "subscription": {
    "endpoint": "https://...",
    "keys": { "p256dh": "...", "auth": "..." }
  },
  "watchlist": [
    { "cityId": "1", "eventId": "123", "urlKey": "filme", "cityName": "São Paulo", "title": "Filme" }
  ],
  "createdAt": 1790000000000,
  "updatedAt": 1790000000000,
  "lastNotifiedAt": null,
  "lastPrices": {
    "1:123": {
      "price": 32.5,
      "url": "/filmes/1/sessoes/123/filme",
      "checkedAt": 1790000000000
    }
  }
}
```

- `lastPrices` guarda o último menor preço de bilheteria observado por
  `cityId:eventId`, a URL relativa para abrir o filme e o timestamp da checagem.
- A gravação no KV só ocorre quando a assinatura é criada/atualizada
  (`/alerts/subscribe`) ou quando o cron altera o estado (primeira observação de
  preço, queda de preço ou remoção). Assinaturas sem mudança não geram write,
  para respeitar o limite de 1.000 writes/dia do KV free.
- As assinaturas ficam armazenadas em texto JSON no KV (sem dados pessoais além
  do endpoint técnico do navegador e dos títulos favoritados escolhidos pelo
  usuário).

## Cron Trigger e verificação de preços

Em `worker/wrangler.toml`:

```toml
[triggers]
crons = ["0 12 * * *"] # 12:00 UTC = 09:00 em Brasília
```

Handler `scheduled`:

- Sem `env.KV` ou sem `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY` e `VAPID_SUBJECT`
  registra aviso e retorna sem enviar push.
- Pagina `KV.list({ prefix: "alert:sub:", limit: 100 })` até o cursor acabar,
  processando no máximo 200 assinaturas por execução.
- Para cada assinatura, verifica no máximo os 5 primeiros itens da watchlist.
- Por filme, busca sessões via
  `/api0/v0/sessions/city/{cityId}/event/{eventId}/partnership/home` (cache
  compartilhado de 5 min na Cache API), coleta sessões habilitadas com
  `defaultSector`, ordena pelo `session.price` apenas como heurística de
  candidatos (nunca exibido) e testa no máximo 3 candidatos, limitado a 40
  consultas de tickets por execução do cron (`MAX_PRICE_CHECKS_PER_RUN`).
- Para cada sessão, consulta
  `/api1/v1/sessions/{id}/sections/{setor}/tickets` (cache 10 min) e escolhe o
  menor preço de bilheteria: ignora `total`/`service`; prioriza ingressos
  inteiros (`id === '1'`, grupo/nome "inteira") e exclui meia-entrada
  (`validation.typeKey === 'halfprice'`, grupo "meia" ou nome "meia"); se não
  houver inteira, usa o menor ingresso publicado com `price > 0`.
- Compara com `lastPrices[cityId:eventId].price`:
  - primeira observação: grava o baseline, sem notificação;
  - preço menor (`novo < anterior - 0.001`): envia Web Push com o novo valor e
    atualiza `lastNotifiedAt` e o baseline;
  - preço igual ou maior: não notifica nem grava (mantém o baseline);
  - falha no envio do push (nem 404/410): mantém o preço anterior em
    `lastPrices` para tentar avisar novamente na próxima execução;
  - resposta 404/410 do serviço de push (assinatura expirada): apaga o registro
    do KV.
- Limites de escala: para mais de 200 assinaturas ou muitas checagens, aumente a
  frequência/limites com cuidado ou migre o armazenamento para D1/Durable
  Objects; o cron não faz fan-out paralelo e respeita os limites por execução.

## Web Push (VAPID + RFC 8291)

Implementação própria com Web Crypto, sem dependências externas:

- **Criptografia de payload:** ECDH P-256 efêmero + HKDF-SHA256 + AES-128-GCM,
  formato `aes128gcm` (RFC 8291/8188), com padding e registro de 4096 bytes.
- **VAPID:** JWT ES256 (`typ` header JWT/ES256, `alg: ES256`, `aud` = origem do
  endpoint, `exp` +12 h, `sub` = `VAPID_SUBJECT`), header
  `Authorization: vapid t=..., k=...`, `TTL: 86400`, `Urgency: normal`.

Segredos/ambiente do Worker:

| Nome | Como configurar | Conteúdo |
| --- | --- | --- |
| `VAPID_PUBLIC_KEY` | `wrangler secret put VAPID_PUBLIC_KEY` (ou var) | Ponto P-256 **não comprimido** (65 bytes, prefixo `0x04`) em base64url. É a mesma chave pública usada no build do frontend. |
| `VAPID_PRIVATE_KEY` | `wrangler secret put VAPID_PRIVATE_KEY` | Escalar privado P-256 (32 bytes) em base64url. Nunca vai para o frontend. |
| `VAPID_SUBJECT` | `wrangler secret put VAPID_SUBJECT` | `mailto:seu-email@dominio` ou URL de contato para o serviço de push. |

Chaves podem ser geradas com `npx web-push generate-vapid-keys` ou biblioteca
equivalente; converta para base64url sem padding. O público do frontend deve ser
o ponto não comprimido (ex.: `B...`), e o Worker valida 65 bytes/prefixo `0x04`.

### Payload e Service Worker de push

O Worker envia JSON:

```json
{
  "title": "Preço caiu: Nome do Filme",
  "body": "De R$ 40,00 por R$ 32,00 na bilheteria, sem taxa de serviço.",
  "url": "/filmes/1/sessoes/123/nome-do-filme",
  "tag": "price-1-123"
}
```

`public/push-worker.js` (escopo `/push/`, registrado pelo
`PushAlertsService`; `public/_headers` envia `Service-Worker-Allowed: /push/`)
trata `push` e `notificationclick`:

- `push`: mostra notificação com `title`, `body`, ícones
  `/icons/icon-192x192.png` e `/icons/icon-72x72.png`, `tag` (padrão
  `bm-price-alert`), `renotify: false`, `data.url` (padrão `/favoritos`).
- `notificationclick`: fecha a notificação, foca uma aba existente do app (ou
  abre o `data.url` em nova janela/aba) no caminho do filme.

O cliente assina com `applicationServerKey = VAPID_PUBLIC_KEY` e envia
`subscription.toJSON()` + watchlist em `POST /alerts/subscribe`; ao desativar,
faz `DELETE /alerts/subscribe` e `registration.pushManager` unsubscribe.

## Deploy do Worker

```bash
cd worker
npx wrangler kv namespace create KV      # copie o id devolvido
# edite wrangler.toml: [[kv_namespaces]] id = "SEU_KV_ID"
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put VAPID_SUBJECT
npx wrangler deploy
```

O `wrangler.toml` traz um `id` placeholder (`SUBSTITUA_PELO_ID_DO_KV`) e o cron
diário. O build do frontend (Cloudflare Pages) precisa receber `BACKEND_URL`
apontando para este Worker e `VAPID_PUBLIC_KEY` igual ao público configurado no
Worker.

## Smoke test manual (local)

```bash
cd worker
npx wrangler dev --test-scheduled
# em outro terminal:
curl -i http://localhost:8787/api0/v0/states
curl -i -X OPTIONS http://localhost:8787/alerts/subscribe
curl -i -X POST http://localhost:8787/alerts/subscribe \
  -H 'Content-Type: application/json' \
  -d '{"subscription":{"endpoint":"https://example.com/push","keys":{"p256dh":"abc","auth":"def"}},"watchlist":[{"cityId":"1","eventId":"10"}]}'
curl -i -X DELETE http://localhost:8787/alerts/subscribe \
  -H 'Content-Type: application/json' \
  -d '{"endpoint":"https://example.com/push"}'
curl "http://localhost:8787/__scheduled?cron=0+12+*+*+*"
```

Para envio real de push em desenvolvimento, configure `VAPID_*` em
`worker/.dev.vars` (não versione esse arquivo) ou via `--var`, registre uma
assinatura real pelo app e dispare o agendado. Valide também que o payload é
aceito pelo navegador de destino e que 404/410 removem a assinatura do KV.

## Limites e considerações

- **KV free:** 1.000 writes/dia, 1.000 lists/dia no plano free. O cron diário
  processa até 200 assinaturas e só grava quando há mudança; monitore o uso e
  migre para D1/Durable Objects se crescer.
- **Cache API:** por data center; a primeira requisição de cada colo vai à
  origem. Tickets são cacheados por 10 min e sessões por 5 min para evitar
  preços desatualizados.
- **Subrequests:** cada invocação do cron faz até 40 checagens de tickets +
  sessões (cada `fetch` à origem com cache compartilhado); mantenha o teto ao
  alterar `checkAlerts`.
- **Segurança:** CORS é aberto (`*`) como no proxy existente, e o endpoint de
  assinatura é a capacidade da assinatura; não há dados sensíveis nas respostas.
  Para restringir origens, ajuste `ALERTS_CORS_HEADERS` e a validação no Worker
  junto com o domínio do app.
