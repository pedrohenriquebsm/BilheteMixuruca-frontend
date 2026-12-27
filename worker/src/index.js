const ORIGINS = {
  '/api0': 'https://api-content.ingresso.com',
  '/api1': 'https://api.ingresso.com',
};

const API_CONTENT = 'https://api-content.ingresso.com';
const API_TICKETS = 'https://api.ingresso.com';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const ALERTS_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const MAX_BODY_BYTES = 16 * 1024;
const MAX_WATCHLIST = 50;
const MAX_PRICE_CHECKS_PER_RUN = 40;
const SUBSCRIPTION_PREFIX = 'alert:sub:';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/alerts/subscribe' || url.pathname === '/alerts/unsubscribe') {
      return handleAlerts(request, env, url);
    }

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
      return new Response('Not Found', { status: 404, headers: CORS_HEADERS });
    }

    const ttl = ttlFor(targetUrl);
    const cache = caches.default;
    const cacheKey = new Request(targetUrl, { method: 'GET' });

    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }

    const kv = env.KV;
    if (kv && ttl >= 1800) {
      const kvValue = await kv.get(targetUrl);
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

    let upstream;
    try {
      upstream = await fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        redirect: 'follow',
      });
    } catch {
      return new Response(JSON.stringify({ error: 'upstream_unavailable' }), {
        status: 502,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json; charset=utf-8',
        },
      });
    }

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

    if (upstream.status === 200) {
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      if (kv && ttl >= 1800) {
        ctx.waitUntil(
          response
            .clone()
            .text()
            .then((text) => kv.put(targetUrl, text, { expirationTtl: ttl }))
            .catch(() => undefined)
        );
      }
    }

    return response;
  },

  async scheduled(event, env, ctx) {
    if (!env.KV) {
      console.warn('KV ausente; alertas não verificados.');
      return;
    }
    if (!env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY || !env.VAPID_SUBJECT) {
      console.warn('Segredos VAPID ausentes; alertas não enviados.');
      return;
    }
    ctx.waitUntil(checkAlerts(env));
  },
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
  if (pathname.startsWith('/v1/sessions/')) return 600;
  if (pathname.startsWith('/v0/sessions/')) return 300;
  if (pathname.startsWith('/v0/carousel/')) return 1800;
  if (pathname.startsWith('/v0/events/')) return 1800;
  return 43200;
}

function jsonResponse(body, status = 200, headers = ALERTS_CORS_HEADERS) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...headers,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function handleAlerts(request, env, url) {
  const method = request.method;
  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: ALERTS_CORS_HEADERS });
  }

  const isUnsubscribe =
    method === 'DELETE' ||
    (url.pathname === '/alerts/unsubscribe' && method === 'POST');
  if (url.pathname === '/alerts/unsubscribe' && method === 'POST') {
    // compatibilidade com clientes antigos
  } else if (url.pathname === '/alerts/subscribe' && method !== 'POST' && method !== 'DELETE') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  } else if (url.pathname === '/alerts/unsubscribe' && method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }

  if (!env.KV) {
    return jsonResponse({ error: 'storage_unavailable' }, 503);
  }

  const contentLength = Number(request.headers.get('content-length') || '0');
  if (contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'payload_too_large' }, 413);
  }

  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return jsonResponse({ error: 'payload_too_large' }, 413);
    }
    body = JSON.parse(text);
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  if (isUnsubscribe) {
    const endpoint =
      typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
    if (!isValidEndpoint(endpoint)) {
      return jsonResponse({ error: 'invalid_endpoint' }, 400);
    }
    const id = await sha256Hex(endpoint);
    await env.KV.delete(`${SUBSCRIPTION_PREFIX}${id}`);
    return jsonResponse({ ok: true });
  }

  const subscription = validateSubscription(body?.subscription);
  if (!subscription) {
    return jsonResponse({ error: 'invalid_subscription' }, 400);
  }
  const watchlist = validateWatchlist(body?.watchlist);
  if (!watchlist) {
    return jsonResponse({ error: 'invalid_watchlist' }, 400);
  }

  const id = await sha256Hex(subscription.endpoint);
  const key = `${SUBSCRIPTION_PREFIX}${id}`;
  let previous = null;
  try {
    const stored = await env.KV.get(key);
    previous = stored ? JSON.parse(stored) : null;
  } catch {
    previous = null;
  }

  const record = {
    subscription,
    watchlist,
    createdAt: previous?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
    lastNotifiedAt: previous?.lastNotifiedAt ?? null,
    lastPrices: previous?.lastPrices ?? {},
  };
  await env.KV.put(key, JSON.stringify(record));
  return jsonResponse({ ok: true });
}

function isValidEndpoint(endpoint) {
  if (!endpoint || endpoint.length > 2048) {
    return false;
  }
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

function cleanString(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function validateSubscription(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const endpoint = cleanString(raw.endpoint, 2048);
  if (!isValidEndpoint(endpoint)) {
    return null;
  }
  const keys = raw.keys;
  if (!keys || typeof keys !== 'object') {
    return null;
  }
  const p256dh = cleanString(keys.p256dh, 200);
  const auth = cleanString(keys.auth, 100);
  if (!p256dh || !auth) {
    return null;
  }
  return { endpoint, keys: { p256dh, auth } };
}

function validateWatchlist(raw) {
  if (!Array.isArray(raw)) {
    return null;
  }
  const result = [];
  const seen = new Set();
  for (const item of raw.slice(0, MAX_WATCHLIST)) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const cityId = cleanString(item.cityId, 40);
    const eventId = cleanString(item.eventId, 40);
    const urlKey = cleanString(item.urlKey, 160);
    if (!cityId || !eventId || !/^[0-9A-Za-z_-]+$/.test(cityId) || !/^[0-9A-Za-z_-]+$/.test(eventId)) {
      continue;
    }
    const pair = `${cityId}:${eventId}`;
    if (seen.has(pair)) {
      continue;
    }
    seen.add(pair);
    result.push({
      cityId,
      eventId,
      urlKey,
      cityName: cleanString(item.cityName, 80),
      title: cleanString(item.title, 160),
    });
  }
  return result;
}

async function sha256Hex(value) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function cachedJson(url, ttlSeconds) {
  const cacheKey = new Request(url, { method: 'GET' });
  try {
    const cached = await caches.default.match(cacheKey);
    if (cached) {
      return await cached.json();
    }
  } catch {
    // segue para origem
  }
  try {
    const upstream = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!upstream.ok) {
      return null;
    }
    const text = await upstream.text();
    try {
      await caches.default.put(
        cacheKey,
        new Response(text, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': `public, max-age=${ttlSeconds}`,
          },
        })
      );
    } catch {
      // cache é opcional
    }
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parsePrice(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isFullTicket(ticket) {
  const group = normalizeText(ticket.groupName);
  const name = normalizeText(ticket.name);
  const validationType = normalizeText(ticket.validation?.typeKey);
  if (validationType === 'halfprice' || group === 'meia' || /\bmeia\b/.test(name)) {
    return false;
  }
  return ticket.id === '1' || group === 'inteira' || /\binteira\b/.test(name);
}

/**
 * Menor preço de bilheteria exibível (inteira; se não houver, o menor
 * ingresso publicado). Nunca usa `service`/`total`.
 */
function selectBoxOfficePrice(response) {
  const tickets = Array.isArray(response)
    ? response
    : Array.isArray(response?.default)
      ? response.default
      : [];
  const priced = tickets
    .map((ticket) => ({ ticket, price: parsePrice(ticket?.price) }))
    .filter((entry) => entry.price !== null);
  if (priced.length === 0) {
    return null;
  }
  const full = priced.filter((entry) => isFullTicket(entry.ticket));
  const pool = full.length > 0 ? full : priced;
  return pool.reduce((min, entry) => Math.min(min, entry.price), Number.POSITIVE_INFINITY);
}

function collectCandidateSessions(payload) {
  const candidates = [];
  for (const day of Array.isArray(payload) ? payload : []) {
    for (const theater of day?.theaters ?? []) {
      for (const room of theater?.rooms ?? []) {
        for (const session of room?.sessions ?? []) {
          if (!session?.id || session.enabled === false || !session.defaultSector) {
            continue;
          }
          const hint = parsePrice(session.price) ?? Number.POSITIVE_INFINITY;
          candidates.push({
            id: session.id,
            sector: session.defaultSector,
            hint,
            date: day?.date ?? '',
            theaterId: theater?.id ?? '',
          });
        }
      }
    }
  }
  candidates.sort((a, b) => a.hint - b.hint);
  return candidates.slice(0, 3);
}

async function checkAlerts(env) {
  let priceChecks = 0;
  let cursor;
  let processedSubscriptions = 0;
  const maxSubscriptions = 200;

  do {
    let listResult;
    try {
      listResult = await env.KV.list({
        prefix: SUBSCRIPTION_PREFIX,
        cursor,
        limit: 100,
      });
    } catch (error) {
      console.error('Falha ao listar assinaturas', error);
      return;
    }

    for (const keyInfo of listResult.keys ?? []) {
      if (processedSubscriptions >= maxSubscriptions) {
        return;
      }
      processedSubscriptions++;
      const key = keyInfo.name;
      let record;
      try {
        const raw = await env.KV.get(key);
        record = raw ? JSON.parse(raw) : null;
      } catch {
        continue;
      }
      if (!record?.subscription || !Array.isArray(record.watchlist)) {
        continue;
      }

      let recordChanged = false;
      let removed = false;

      for (const item of record.watchlist.slice(0, 5)) {
        if (priceChecks >= MAX_PRICE_CHECKS_PER_RUN) {
          break;
        }
        const priceKey = `${item.cityId}:${item.eventId}`;
        const sessionsUrl = `${API_CONTENT}/api0/v0/sessions/city/${encodeURIComponent(
          item.cityId
        )}/event/${encodeURIComponent(item.eventId)}/partnership/home`;
        const sessionsPayload = await cachedJson(sessionsUrl, 300);
        if (!sessionsPayload) {
          continue;
        }
        const candidates = collectCandidateSessions(sessionsPayload);
        let minPrice = null;
        for (const candidate of candidates) {
          if (priceChecks >= MAX_PRICE_CHECKS_PER_RUN) {
            break;
          }
          priceChecks++;
          const ticketsUrl = `${API_TICKETS}/api1/v1/sessions/${encodeURIComponent(
            candidate.id
          )}/sections/${encodeURIComponent(candidate.sector)}/tickets`;
          const tickets = await cachedJson(ticketsUrl, 600);
          const price = selectBoxOfficePrice(tickets);
          if (price !== null && (minPrice === null || price < minPrice)) {
            minPrice = price;
          }
        }
        if (minPrice === null) {
          continue;
        }

        const previous = record.lastPrices?.[priceKey] ?? null;
        const previousPrice =
          typeof previous?.price === 'number' ? previous.price : null;
        const urlKey = item.urlKey || item.eventId;
        const targetUrl = `/filmes/${encodeURIComponent(
          item.cityId
        )}/sessoes/${encodeURIComponent(item.eventId)}/${encodeURIComponent(urlKey)}`;

        let notificationFailed = false;
        if (previousPrice !== null && minPrice < previousPrice - 0.001) {
          const title = item.title || record.title || 'Seu filme favorito';
          const payload = {
            title: `Preço caiu: ${title}`,
            body: `De ${formatBrl(previousPrice)} por ${formatBrl(minPrice)} na bilheteria, sem taxa de serviço.`,
            url: targetUrl,
            tag: `price-${item.cityId}-${item.eventId}`,
          };
          const result = await sendWebPush(env, record.subscription, payload);
          if (result.gone) {
            await env.KV.delete(key).catch(() => undefined);
            removed = true;
            break;
          }
          if (result.ok) {
            record.lastNotifiedAt = Date.now();
            recordChanged = true;
          } else {
            // Mantém o preço anterior como referência para tentar avisar de
            // novo na próxima execução em vez de perder a queda.
            notificationFailed = true;
          }
        }

        if (
          !notificationFailed &&
          (previousPrice === null || minPrice !== previousPrice)
        ) {
          record.lastPrices = record.lastPrices || {};
          record.lastPrices[priceKey] = {
            price: minPrice,
            url: targetUrl,
            checkedAt: Date.now(),
          };
          recordChanged = true;
        }
      }

      if (!removed && recordChanged) {
        try {
          await env.KV.put(key, JSON.stringify(record));
        } catch (error) {
          console.warn('Falha ao atualizar assinatura', key, error);
        }
      }
    }

    cursor = listResult.list_complete ? undefined : listResult.cursor;
  } while (cursor);
}

function formatBrl(value) {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  } catch {
    return `R$ ${value.toFixed(2)}`;
  }
}

/* ----------------------------- Web Push ----------------------------- */

function base64UrlToBytes(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, array) => sum + array.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const array of arrays) {
    result.set(array, offset);
    offset += array.length;
  }
  return result;
}

async function hmacSha256(keyBytes, data) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
}

async function hkdfExtract(salt, ikm) {
  const zeroSalt = new Uint8Array(32);
  return hmacSha256(salt && salt.length ? salt : zeroSalt, ikm);
}

async function hkdfExpand(prk, info, length) {
  const output = new Uint8Array(length);
  let previous = new Uint8Array(0);
  let offset = 0;
  let counter = 1;
  while (offset < length) {
    const input = concatBytes(previous, info, new Uint8Array([counter++]));
    previous = await hmacSha256(prk, input);
    const take = Math.min(previous.length, length - offset);
    output.set(previous.slice(0, take), offset);
    offset += take;
  }
  return output;
}

async function encryptPayload(subscription, payloadText) {
  const clientPublic = base64UrlToBytes(subscription.keys.p256dh);
  const authSecret = base64UrlToBytes(subscription.keys.auth);
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const ephemeralPublicRaw = new Uint8Array(
    await crypto.subtle.exportKey('raw', ephemeral.publicKey)
  );
  const clientPublicKey = await crypto.subtle.importKey(
    'raw',
    clientPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: clientPublicKey },
      ephemeral.privateKey,
      256
    )
  );

  const prkKey = await hkdfExtract(authSecret, sharedSecret);
  const keyInfo = concatBytes(
    new TextEncoder().encode('WebPush: info\0'),
    clientPublic,
    ephemeralPublicRaw
  );
  const ikm = await hkdfExpand(prkKey, keyInfo, 32);
  const prk = await hkdfExtract(salt, ikm);
  const cek = await hkdfExpand(
    prk,
    new TextEncoder().encode('Content-Encoding: aes128gcm\0'),
    16
  );
  const nonce = await hkdfExpand(
    prk,
    new TextEncoder().encode('Content-Encoding: nonce\0'),
    12
  );

  const plaintext = concatBytes(new TextEncoder().encode(payloadText), new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey(
    'raw',
    cek,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce, tagLength: 128 },
      aesKey,
      plaintext
    )
  );

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096, false);
  const header = concatBytes(
    salt,
    recordSize,
    new Uint8Array([ephemeralPublicRaw.length]),
    ephemeralPublicRaw
  );
  return concatBytes(header, ciphertext);
}

async function createVapidJwt(env, audience) {
  const publicKeyBytes = base64UrlToBytes(env.VAPID_PUBLIC_KEY.trim());
  if (publicKeyBytes.length !== 65 || publicKeyBytes[0] !== 4) {
    throw new Error('VAPID_PUBLIC_KEY inválida (esperado ponto P-256 não comprimido).');
  }
  const x = bytesToBase64Url(publicKeyBytes.slice(1, 33));
  const y = bytesToBase64Url(publicKeyBytes.slice(33, 65));
  const d = bytesToBase64Url(base64UrlToBytes(env.VAPID_PRIVATE_KEY.trim()));
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x, y, d, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const header = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
  );
  const claims = bytesToBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: env.VAPID_SUBJECT,
      })
    )
  );
  const signingInput = `${header}.${claims}`;
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      privateKey,
      new TextEncoder().encode(signingInput)
    )
  );
  const jwt = `${signingInput}.${bytesToBase64Url(signature)}`;
  const k = bytesToBase64Url(publicKeyBytes);
  return `vapid t=${jwt}, k=${k}`;
}

async function sendWebPush(env, subscription, payload) {
  try {
    const endpointUrl = new URL(subscription.endpoint);
    const encrypted = await encryptPayload(subscription, JSON.stringify(payload));
    const authorization = await createVapidJwt(env, endpointUrl.origin);
    const response = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'normal',
      },
      body: encrypted,
    });
    if (response.status === 404 || response.status === 410) {
      return { ok: false, gone: true };
    }
    if (response.ok) {
      return { ok: true, gone: false };
    }
    console.warn('Web Push falhou', response.status);
    return { ok: false, gone: false };
  } catch (error) {
    console.warn('Erro ao enviar Web Push', error);
    return { ok: false, gone: false };
  }
}
