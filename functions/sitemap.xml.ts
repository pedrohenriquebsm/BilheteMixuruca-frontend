import {
  SITE_NAME,
  DEFAULT_SITE_ORIGIN,
  escapeXml,
  getStates,
} from './_shared/seo';

export async function onRequestGet(context: any): Promise<Response> {
  const origin = new URL(context.request.url).origin || DEFAULT_SITE_ORIGIN;
  const states = await getStates(context.env);
  const urls: Array<{ loc: string; changefreq: string; priority: string }> = [
    { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/privacidade`, changefreq: 'yearly', priority: '0.3' },
  ];

  for (const state of states) {
    for (const city of state.cities ?? []) {
      if (!city?.id) {
        continue;
      }
      urls.push({
        loc: `${origin}/filmes/${encodeURIComponent(city.id)}`,
        changefreq: 'daily',
        priority: '0.8',
      });
    }
  }

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(
      (entry) =>
        `  <url><loc>${escapeXml(entry.loc)}</loc><changefreq>${entry.changefreq}</changefreq><priority>${entry.priority}</priority></url>`
    ),
    '</urlset>',
  ].join('\n');

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
