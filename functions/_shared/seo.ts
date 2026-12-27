export const SITE_NAME = 'Bilhete Mixuruca';
export const DEFAULT_API_BASE =
  'https://bilhetemixuruca.20221002800645.workers.dev';
export const DEFAULT_SITE_ORIGIN = 'https://bilhetemixuruca.pages.dev';

const BOT_UA =
  /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|pinterestbot|googlebot|bingbot|duckduckbot|yandexbot|applebot|embedly|quora link preview|outbrain|vkshare|w3c_validator|redditbot/i;

export function isBot(userAgent: string | null): boolean {
  return BOT_UA.test(userAgent ?? '');
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(value: unknown): string {
  return escapeHtml(value);
}

export function normalizeText(value?: string | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatUrlKeyAsTitle(urlKey?: string | null): string {
  return (urlKey ?? '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncate(value: string, max = 155): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) {
    return clean;
  }
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function pickPosterUrl(
  images?: Array<{ url?: string | null; type?: string | null }> | null
): string | null {
  const list = (images ?? []).filter((image) => !!image?.url);
  for (const preferred of ['PosterPortrait', 'PosterHorizontal']) {
    const found = list.find((image) => image.type === preferred);
    if (found?.url) {
      return found.url;
    }
  }
  return list[0]?.url ?? null;
}

export function absoluteUrl(value: string, origin: string): string {
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  return new URL(value.startsWith('/') ? value : `/${value}`, origin).toString();
}

export function formatContentRating(value?: string | null): string | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed === 'L') {
    return 'Livre';
  }
  const aRating = /^A(\d+)$/i.exec(trimmed);
  if (aRating) {
    return `${aRating[1]} anos`;
  }
  if (/^\d+$/.test(trimmed)) {
    return `${trimmed} anos`;
  }
  return trimmed;
}

export interface MetaInput {
  title: string;
  description: string;
  canonical: string;
  image?: string | null;
  type?: string;
  jsonLd?: Record<string, unknown> | null;
}

export function renderMetaTags(input: MetaInput): string {
  const title = escapeHtml(input.title);
  const description = escapeHtml(input.description);
  const canonical = escapeHtml(input.canonical);
  const image = input.image ? escapeHtml(input.image) : '';
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<link rel="canonical" href="${canonical}">`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:type" content="${escapeHtml(input.type ?? 'website')}">`,
    `<meta property="og:url" content="${canonical}">`,
    `<meta property="og:locale" content="pt_BR">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${description}">`,
  ];
  if (image) {
    tags.push(`<meta property="og:image" content="${image}">`);
    tags.push(`<meta name="twitter:image" content="${image}">`);
  }
  if (input.jsonLd) {
    const json = JSON.stringify(input.jsonLd).replace(/</g, '\\u003c');
    tags.push(`<script type="application/ld+json" id="app-jsonld">${json}</script>`);
  }
  return tags.join('\n  ');
}

export function injectMetadata(html: string, tags: string): string {
  let cleaned = html
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '')
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*>/gi, '')
    .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, '')
    .replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');

  if (/<\/head>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<\/head>/i, `  ${tags}\n</head>`);
  } else {
    cleaned = `${tags}\n${cleaned}`;
  }
  return cleaned;
}

export function apiBase(env: Record<string, unknown> | undefined): string {
  const configured = env?.['BACKEND_URL'] ?? env?.['API_BASE_URL'];
  return (typeof configured === 'string' && configured.trim()
    ? configured.trim()
    : DEFAULT_API_BASE
  ).replace(/\/+$/, '');
}

export function pageHeaders(): Record<string, string> {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  };
}

export async function getShellHtml(context: any): Promise<string | null> {
  try {
    const indexUrl = new URL('/index.html', context.request.url).toString();
    const assetRequest = new Request(indexUrl, { method: 'GET' });
    const response = await context.env.ASSETS.fetch(assetRequest);
    if (response.ok) {
      return await response.text();
    }
  } catch {
    // tenta context.next abaixo
  }
  try {
    const response = await context.next();
    if (response.ok) {
      return await response.text();
    }
  } catch {
    // ignore
  }
  return null;
}

export async function serveStaticShell(context: any): Promise<Response> {
  try {
    const indexUrl = new URL('/index.html', context.request.url).toString();
    const response = await context.env.ASSETS.fetch(
      new Request(indexUrl, { method: 'GET' })
    );
    if (response.ok) {
      return new Response(response.body, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0, must-revalidate',
        },
      });
    }
  } catch {
    // usa next
  }
  return context.next();
}

export async function fetchJsonCached(
  url: string,
  ttlSeconds: number
): Promise<unknown | null> {
  const cacheKey = new Request(url, { method: 'GET' });
  try {
    const cache = (globalThis as any).caches?.default;
    if (cache) {
      const cached = await cache.match(cacheKey);
      if (cached) {
        return await cached.json();
      }
    }

    const upstream = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!upstream.ok) {
      return null;
    }
    const text = await upstream.text();
    if (cache) {
      try {
        await cache.put(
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
        // cache é otimização; segue sem ele
      }
    }
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export interface StateLike {
  name?: string;
  uf?: string;
  cities?: Array<{
    id?: string;
    name?: string;
    uf?: string;
    state?: string;
    urlKey?: string;
  }> | null;
}

export async function getStates(env: Record<string, unknown> | undefined): Promise<StateLike[]> {
  const base = apiBase(env);
  const data = await fetchJsonCached(`${base}/api0/v0/states`, 43200);
  return Array.isArray(data) ? (data as StateLike[]) : [];
}

export function findCity(
  states: StateLike[],
  idCity: string
): { id: string; name: string; uf: string; state: string } | null {
  for (const state of states) {
    for (const city of state.cities ?? []) {
      if (city.id === idCity) {
        return {
          id: city.id,
          name: city.name ?? '',
          uf: city.uf || state.uf || '',
          state: city.state || state.name || '',
        };
      }
    }
  }
  return null;
}

export function htmlResponse(
  html: string,
  cacheControl: string,
  status = 200
): Response {
  return new Response(html, {
    status,
    headers: {
      ...pageHeaders(),
      'Cache-Control': cacheControl,
    },
  });
}
