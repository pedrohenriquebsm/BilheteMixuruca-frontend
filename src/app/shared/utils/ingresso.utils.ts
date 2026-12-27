import { Image } from '../interfaces/image.interface';
import { Ticket, TicketsResponse } from '../interfaces/price.interface';
import type { SessionPriceKind } from '../interfaces/sessionsPayload.interface';

export const POSTER_PLACEHOLDER = '/poster-placeholder.svg';

export interface TicketSelection {
  fullPrice: number | null;
  halfPrice: number | null;
  fromPrice: number | null;
  priceKind: SessionPriceKind;
}

export function emptyTicketSelection(): TicketSelection {
  return {
    fullPrice: null,
    halfPrice: null,
    fromPrice: null,
    priceKind: 'indisponivel',
  };
}

export function normalizeText(value?: string | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function parsePrice(value?: number | string | null): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function classifyTicket(ticket: Ticket): 'full' | 'half' | 'other' {
  if (parsePrice(ticket.price) === null) {
    return 'other';
  }

  const group = normalizeText(ticket.groupName);
  const name = normalizeText(ticket.name);
  const validationType = normalizeText(ticket.validation?.typeKey);

  if (
    validationType === 'halfprice' ||
    group === 'meia' ||
    /\bmeia\b/.test(name)
  ) {
    return 'half';
  }

  if (
    ticket.id === '1' ||
    group === 'inteira' ||
    /\binteira\b/.test(name)
  ) {
    return 'full';
  }

  return 'other';
}

function cheapestWithPrice(tickets: Ticket[]): { ticket: Ticket; price: number } | null {
  let best: { ticket: Ticket; price: number } | null = null;

  for (const ticket of tickets) {
    const price = parsePrice(ticket.price);
    if (price === null) {
      continue;
    }
    if (!best || price < best.price) {
      best = { ticket, price };
    }
  }

  return best;
}

export function selectTicketPrices(
  response?: TicketsResponse | Ticket[] | null
): TicketSelection {
  const tickets = Array.isArray(response) ? response : response?.default ?? [];

  const full = cheapestWithPrice(tickets.filter((ticket) => classifyTicket(ticket) === 'full'));
  let half = cheapestWithPrice(tickets.filter((ticket) => classifyTicket(ticket) === 'half'));

  // Algumas redes (ex.: Cineflix) chamam a meia de "Ingresso Promocional"
  // e não enviam groupName. Só usamos como fallback quando o valor é
  // claramente menor que a inteira.
  if (!half && full) {
    const promotional = cheapestWithPrice(
      tickets.filter((ticket) => {
        const name = normalizeText(ticket.name);
        const price = parsePrice(ticket.price);
        return (
          classifyTicket(ticket) === 'other' &&
          name.includes('promocional') &&
          price !== null &&
          price <= full.price * 0.6
        );
      })
    );
    if (promotional) {
      half = promotional;
    }
  }

  const cheapest = cheapestWithPrice(tickets);
  const from = full ?? cheapest;

  return {
    fullPrice: full?.price ?? null,
    halfPrice: half?.price ?? null,
    fromPrice: from?.price ?? null,
    priceKind: full ? 'inteira' : from ? 'promocional' : 'indisponivel',
  };
}

export function pickImageUrl(
  images?: Image[] | null,
  preferredTypes: string[] = ['PosterPortrait', 'PosterHorizontal']
): string | null {
  const list = (images ?? []).filter((image) => !!image?.url);

  for (const type of preferredTypes) {
    const found = list.find((image) => image.type === type);
    if (found?.url) {
      return found.url;
    }
  }

  return list[0]?.url ?? null;
}

export function formatUrlKeyAsTitle(urlKey?: string | null): string {
  return (urlKey ?? '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function uniqueStrings(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const trimmed = (value ?? '').trim();
    if (!trimmed) {
      continue;
    }
    const key = normalizeText(trimmed);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

/** Modos do filtro de horário na página de sessões. */
export type TimeFilterMode = 'none' | 'from' | 'before' | 'between' | 'exact';

/**
 * Converte `HH:mm` ou `HH:mm:ss` em minutos desde meia-noite.
 * Aceita hora com 1 ou 2 dígitos.
 */
export function parseTimeToMinutes(value?: string | null): number | null {
  if (!value) {
    return null;
  }

  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours > 23 || minutes > 59) {
    return null;
  }

  return hours * 60 + minutes;
}

/**
 * Indica se o horário da sessão passa no filtro.
 * Com modo incompleto (sem horário preenchido), não filtra.
 */
export function matchesTimeFilter(
  sessionTime: string,
  mode: TimeFilterMode,
  start: string,
  end = ''
): boolean {
  if (mode === 'none') {
    return true;
  }

  const startMinutes = parseTimeToMinutes(start);
  if (startMinutes === null) {
    return true;
  }

  const sessionMinutes = parseTimeToMinutes(sessionTime);
  if (sessionMinutes === null) {
    return false;
  }

  switch (mode) {
    case 'from':
      return sessionMinutes >= startMinutes;
    case 'before':
      return sessionMinutes < startMinutes;
    case 'exact':
      return sessionMinutes === startMinutes;
    case 'between': {
      const endMinutes = parseTimeToMinutes(end);
      if (endMinutes === null) {
        return true;
      }
      const lo = Math.min(startMinutes, endMinutes);
      const hi = Math.max(startMinutes, endMinutes);
      return sessionMinutes >= lo && sessionMinutes <= hi;
    }
    default:
      return true;
  }
}

/** True quando o filtro de horário está completo e deve ser aplicado. */
export function isTimeFilterActive(
  mode: TimeFilterMode,
  start: string,
  end = ''
): boolean {
  if (mode === 'none' || parseTimeToMinutes(start) === null) {
    return false;
  }
  if (mode === 'between' && parseTimeToMinutes(end) === null) {
    return false;
  }
  return true;
}

export type LanguageKind = 'dublado' | 'legendado' | 'original';

export function languageKindFromLabel(label?: string | null): LanguageKind | null {
  const normalized = normalizeText(label);
  if (!normalized) {
    return null;
  }
  if (normalized.includes('dubl')) {
    return 'dublado';
  }
  if (normalized.includes('leg')) {
    return 'legendado';
  }
  if (normalized.includes('original')) {
    return 'original';
  }
  return null;
}

export function isLanguageLabel(label?: string | null): boolean {
  return languageKindFromLabel(label) !== null;
}

export function languageKindLabel(kind: LanguageKind): string {
  switch (kind) {
    case 'dublado':
      return 'Dublado';
    case 'legendado':
      return 'Legendado';
    case 'original':
      return 'Original';
  }
}

/** Formata o `contentRating` da API ("14 anos", "A12", "Livre", "L"). */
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

/** Formata `duration` da API ("165" minutos ou texto já formatado). */
export function formatDurationMinutes(duration?: string | number | null): string | null {
  if (duration === null || duration === undefined) {
    return null;
  }
  const trimmed = String(duration).trim();
  if (!trimmed) {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    const total = Number(trimmed);
    if (total <= 0) {
      return null;
    }
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    if (hours === 0) {
      return `${minutes}min`;
    }
    return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}min`;
  }
  return trimmed;
}

export interface TheaterAddressParts {
  address?: string | null;
  number?: string | null;
  addressComplement?: string | null;
  neighborhood?: string | null;
  cityName?: string | null;
  uf?: string | null;
}

export function composeTheaterAddress(parts: TheaterAddressParts): string {
  const street = [parts.address?.trim(), parts.number?.trim()].filter(Boolean).join(', ');
  const complement = parts.addressComplement?.trim();
  const neighborhood = parts.neighborhood?.trim();
  const city = [parts.cityName?.trim(), parts.uf?.trim()].filter(Boolean).join('/');
  return [street, complement, neighborhood, city].filter(Boolean).join(' - ');
}

export function buildMapsUrl(query: string): string | null {
  const trimmed = query.trim();
  if (!trimmed) {
    return null;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
}

export function getMinSessionPrice(session: {
  fullPrice: number | null;
  fromPrice: number | null;
}): number | null {
  return session.fullPrice ?? session.fromPrice ?? null;
}

export function formatBrl(value: number): string {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  } catch {
    return `R$ ${value.toFixed(2)}`;
  }
}

