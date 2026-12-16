import { Image } from '../interfaces/image.interface';
import { Ticket, TicketsResponse } from '../interfaces/price.interface';
import { SessionPriceKind } from '../interfaces/sessionsPayload.interface';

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
