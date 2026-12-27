import {
  SITE_NAME,
  findCity,
  getShellHtml,
  getStates,
  htmlResponse,
  injectMetadata,
  isBot,
  renderMetaTags,
  serveStaticShell,
} from '../_shared/seo';

function paramValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

export async function onRequestGet(context: any): Promise<Response> {
  const userAgent = context.request.headers.get('user-agent');
  if (!isBot(userAgent)) {
    return serveStaticShell(context);
  }

  const idCity = paramValue(context.params?.idCity);
  const origin = new URL(context.request.url).origin;
  const canonical = `${origin}/filmes/${encodeURIComponent(idCity)}`;
  const states = await getStates(context.env);
  const city = findCity(states, idCity);

  const title = city
    ? `Filmes em cartaz em ${city.name} (${city.uf}) | ${SITE_NAME}`
    : `Filmes em cartaz | ${SITE_NAME}`;
  const description = city
    ? `Veja os filmes em cartaz, em breve e em pré-venda em ${city.name} (${city.uf}), com sessões e preços de bilheteria sem taxa de serviço.`
    : 'Veja os filmes em cartaz, em breve e em pré-venda, com sessões e preços de bilheteria sem taxa de serviço.';

  const shell = await getShellHtml(context);
  if (!shell) {
    return serveStaticShell(context);
  }

  let jsonLd: Record<string, unknown> | null = null;
  if (city) {
    jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `Filmes em cartaz em ${city.name}`,
      description,
      url: canonical,
      inLanguage: 'pt-BR',
      about: {
        '@type': 'City',
        name: city.name,
        address: {
          '@type': 'PostalAddress',
          addressLocality: city.name,
          addressRegion: city.uf,
          addressCountry: 'BR',
        },
      },
    };
  }

  const tags = renderMetaTags({
    title,
    description,
    canonical,
    image: `${origin}/icons/icon-512x512.png`,
    jsonLd,
  });
  const html = injectMetadata(shell, tags);
  return htmlResponse(html, 'public, max-age=300, s-maxage=1800');
}
