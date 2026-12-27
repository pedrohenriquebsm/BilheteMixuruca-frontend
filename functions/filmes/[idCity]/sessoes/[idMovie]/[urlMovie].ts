import {
  SITE_NAME,
  apiBase,
  fetchJsonCached,
  findCity,
  formatContentRating,
  formatUrlKeyAsTitle,
  getShellHtml,
  getStates,
  htmlResponse,
  injectMetadata,
  isBot,
  pickPosterUrl,
  renderMetaTags,
  serveStaticShell,
  truncate,
} from '../../../../_shared/seo';

function paramValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

interface EventLike {
  title?: string | null;
  originalTitle?: string | null;
  synopsis?: string | null;
  contentRating?: string | null;
  duration?: string | number | null;
  releaseYear?: number | null;
  countryOrigin?: string | null;
  genres?: string[] | null;
  cast?: string | null;
  director?: string | null;
  images?: Array<{ url?: string | null; type?: string | null }> | null;
}

function parseDurationMinutes(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const match = /^(\d{2,3})$/.exec(String(value).trim());
  if (!match) {
    return null;
  }
  const minutes = Number(match[1]);
  return minutes > 0 ? minutes : null;
}

async function getEvent(
  base: string,
  idMovie: string,
  urlMovie: string
): Promise<EventLike | null> {
  if (idMovie) {
    const data = await fetchJsonCached(
      `${base}/api0/v0/events/${encodeURIComponent(idMovie)}/partnership/home`,
      1800
    );
    const event = Array.isArray(data) ? data[0] : data;
    if (event && typeof event === 'object') {
      return event as EventLike;
    }
  }
  if (urlMovie) {
    const data = await fetchJsonCached(
      `${base}/api0/v0/events/url-key/${encodeURIComponent(urlMovie)}/partnership/home`,
      1800
    );
    const event = Array.isArray(data) ? data[0] : data;
    if (event && typeof event === 'object') {
      return event as EventLike;
    }
  }
  return null;
}

export async function onRequestGet(context: any): Promise<Response> {
  const userAgent = context.request.headers.get('user-agent');
  if (!isBot(userAgent)) {
    return serveStaticShell(context);
  }

  const idCity = paramValue(context.params?.idCity);
  const idMovie = paramValue(context.params?.idMovie);
  const urlMovie = paramValue(context.params?.urlMovie);
  const origin = new URL(context.request.url).origin;
  const canonical = `${origin}/filmes/${encodeURIComponent(
    idCity
  )}/sessoes/${encodeURIComponent(idMovie)}/${encodeURIComponent(urlMovie)}`;

  const shell = await getShellHtml(context);
  if (!shell) {
    return serveStaticShell(context);
  }

  const base = apiBase(context.env);
  const [states, event] = await Promise.all([
    getStates(context.env),
    getEvent(base, idMovie, urlMovie),
  ]);
  const city = findCity(states, idCity);
  const titleMovie =
    event?.title?.trim() || formatUrlKeyAsTitle(urlMovie) || 'Filme';

  const title = `${titleMovie} — sessões, horários e preços | ${SITE_NAME}`;
  const description =
    (event?.synopsis?.trim() && truncate(event.synopsis, 155)) ||
    `Sessões, horários e preços de bilheteria sem taxa de serviço para ${titleMovie}${
      city ? ` em ${city.name} (${city.uf})` : ''
    }.`;

  const poster = pickPosterUrl(event?.images);
  const image = poster
    ? /^https?:\/\//i.test(poster)
      ? poster
      : `${origin}${poster.startsWith('/') ? poster : `/${poster}`}`
    : `${origin}/icons/icon-512x512.png`;

  const duration = parseDurationMinutes(event?.duration);
  const rating = formatContentRating(event?.contentRating);
  const movie: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Movie',
    name: titleMovie,
    description: event?.synopsis?.trim() || description,
    url: canonical,
    image,
    inLanguage: 'pt-BR',
  };
  if (event?.originalTitle && event.originalTitle !== titleMovie) {
    movie['alternateName'] = event.originalTitle;
  }
  if (rating) {
    movie['contentRating'] = rating;
  }
  if (duration) {
    movie['duration'] = `PT${duration}M`;
  }
  if (event?.releaseYear) {
    movie['datePublished'] = String(event.releaseYear);
  }
  if (event?.countryOrigin) {
    movie['countryOfOrigin'] = event.countryOrigin;
  }
  if (event?.genres?.length) {
    movie['genre'] = event.genres;
  }
  if (event?.director?.trim()) {
    movie['director'] = { '@type': 'Person', name: event.director.trim() };
  }
  if (event?.cast?.trim()) {
    movie['actor'] = event.cast
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .slice(0, 8)
      .map((name) => ({ '@type': 'Person', name }));
  }

  const tags = renderMetaTags({
    title,
    description,
    canonical,
    image,
    type: 'video.movie',
    jsonLd: movie,
  });
  const html = injectMetadata(shell, tags);
  return htmlResponse(html, 'public, max-age=300, s-maxage=1800');
}
