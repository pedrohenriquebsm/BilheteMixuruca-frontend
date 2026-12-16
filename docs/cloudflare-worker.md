# Cloudflare Worker — proxy e cache da API do Ingresso

O frontend continua usando os mesmos caminhos de antes:

- `/api0/*` → `https://api-content.ingresso.com/*`
- `/api1/*` → `https://api.ingresso.com/*`

Não é necessário mudar nenhuma URL no Angular. As alterações abaixo são
recomendadas para o Worker continuar rápido e não servir preço velho.

## O que mudar no Worker atual

1. **TTL por tipo de rota** — hoje tudo fica 24 h no KV, inclusive
   `/api1/v1/sessions/{id}/sections/{setor}/tickets`. Preço de ingresso muda e
   24 h é muito tempo. Use:
   - tickets/preços: 10 min
   - sessões: 5 min
   - carrossel/eventos: 30 min
   - estados/cidades: 12 h
2. **Cache API (`caches.default`)** — evita gastar a cota de writes do KV
   (1.000/dia no plano free). Um único dia de São Paulo pode carregar ~700
   sessões, ou seja, ~700 respostas de tickets.
3. **KV só para conteúdo longo** — estados, cidades, eventos e carrossel.
4. **Só cachear HTTP 200** — não guarde 204/404/erros.
5. **CORS também no `OPTIONS`**.
6. **Não repassar todos os headers do navegador** para o Ingresso. Envie apenas
   `Accept: application/json`; isso evita problemas com `Origin`/`Host`.

## Código completo sugerido

```js
const ORIGINS = {
  '/api0': 'https://api-content.ingresso.com',
  '/api1': 'https://api.ingresso.com',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function resolveTarget(url) {
  for (const [prefix, origin] of Object.entries(ORIGINS)) {
    if (url.pathname.startsWith(prefix)) {
      return origin + url.pathname.slice(prefix.length) + url.search;
    }
  }
  return null;
}

function ttlFor(targetUrl) {
  const { pathname } = new URL(targetUrl);

  if (pathname.startsWith('/v1/sessions/')) return 600; // tickets (preço sem taxa)
  if (pathname.startsWith('/v0/sessions/')) return 300; // sessões
  if (pathname.startsWith('/v0/carousel/')) return 1800; // catálogo
  if (pathname.startsWith('/v0/events/')) return 1800; // detalhe/lista de filmes

  return 43200; // estados/cidades e conteúdo estável
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method !== 'GET') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: CORS_HEADERS,
      });
    }

    const targetUrl = resolveTarget(url);
    if (!targetUrl) {
      return new Response('Not Found', {
        status: 404,
        headers: CORS_HEADERS,
      });
    }

    const ttl = ttlFor(targetUrl);
    const cache = caches.default;
    const cacheKey = new Request(targetUrl, { method: 'GET' });

    // 1. Cache de borda (não consome writes do KV).
    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }

    // 2. KV apenas para conteúdo que muda pouco.
    if (env.KV && ttl >= 1800) {
      const kvValue = await env.KV.get(targetUrl);
      if (kvValue) {
        return new Response(kvValue, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': `public, max-age=${ttl}`,
          },
        });
      }
    }

    // 3. Origem.
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      redirect: 'follow',
    });

    const headers = new Headers(upstream.headers);
    headers.set('Access-Control-Allow-Origin', CORS_HEADERS['Access-Control-Allow-Origin']);
    headers.set('Access-Control-Allow-Methods', CORS_HEADERS['Access-Control-Allow-Methods']);
    headers.set('Access-Control-Allow-Headers', CORS_HEADERS['Access-Control-Allow-Headers']);
    headers.set('Cache-Control', `public, max-age=${ttl}`);

    const response = new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });

    // 4. Só guarda respostas boas. 204 (sem sessões) e 404 não entram no cache.
    if (upstream.status === 200) {
      ctx.waitUntil(cache.put(cacheKey, response.clone()));

      if (env.KV && ttl >= 1800) {
        ctx.waitUntil(
          response
            .clone()
            .text()
            .then((text) => env.KV.put(targetUrl, text, { expirationTtl: ttl }))
        );
      }
    }

    return response;
  },
};
```

## Deploy

```bash
npx wrangler deploy
```

O binding `KV` pode continuar configurado no `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "KV"
id = "SEU_KV_ID"
```

Se preferir, remova o KV e use apenas a Cache API: o Worker continua
funcionando, porque o bloco do KV só roda quando `env.KV` existe.

## Limites que valem lembrar

- **Cache API** é por colo (data center). A primeira requisição de cada colo vai
  à origem; as seguintes são servidas do cache.
- **KV free**: 1.000 writes/dia. Por isso tickets e sessões usam Cache API.
- **Subrequests**: cada requisição do frontend gera 1 subrequest no Worker, o
  que fica dentro do limite por invocação. O problema seria tentar buscar todas
  as sessões de uma cidade em uma única invocação — o frontend não faz isso.
- Ao filtrar por dia/cinema em São Paulo, o app pode disparar ~700 requisições
  de preço. Elas são cacheáveis por 10 min e o frontend limita a concorrência a
  8 por vez.
