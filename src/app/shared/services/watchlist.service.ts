import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { readStorage, writeStorage } from '../utils/storage';

export interface WatchlistItem {
  cityId: string;
  cityName: string;
  eventId: string;
  urlKey: string;
  title: string;
  posterUrl: string;
  addedAt: number;
  lastSeenMinPrice: number | null;
  lastPriceCheckedAt: number | null;
}

export type WatchlistInput = Pick<
  WatchlistItem,
  'cityId' | 'cityName' | 'eventId' | 'urlKey' | 'title' | 'posterUrl'
>;

export interface PriceDropNotice {
  item: WatchlistItem;
  previousPrice: number;
  newPrice: number;
}

const WATCHLIST_KEY = 'bm:watchlist';
const MAX_ITEMS = 100;

export function watchlistKey(cityId: string, eventId: string): string {
  return `${cityId}:${eventId}`;
}

function sanitizeItem(value: unknown): WatchlistItem | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const item = value as Partial<WatchlistItem>;
  if (
    typeof item.cityId !== 'string' ||
    typeof item.eventId !== 'string' ||
    typeof item.title !== 'string'
  ) {
    return null;
  }
  return {
    cityId: item.cityId,
    cityName: typeof item.cityName === 'string' ? item.cityName : '',
    eventId: item.eventId,
    urlKey: typeof item.urlKey === 'string' ? item.urlKey : '',
    title: item.title,
    posterUrl: typeof item.posterUrl === 'string' ? item.posterUrl : '',
    addedAt: typeof item.addedAt === 'number' ? item.addedAt : Date.now(),
    lastSeenMinPrice:
      typeof item.lastSeenMinPrice === 'number' && item.lastSeenMinPrice > 0
        ? item.lastSeenMinPrice
        : null,
    lastPriceCheckedAt:
      typeof item.lastPriceCheckedAt === 'number' ? item.lastPriceCheckedAt : null,
  };
}

function sanitizeList(value: unknown): WatchlistItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const result: WatchlistItem[] = [];
  for (const entry of value) {
    const item = sanitizeItem(entry);
    if (!item) {
      continue;
    }
    const key = watchlistKey(item.cityId, item.eventId);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(item);
    if (result.length >= MAX_ITEMS) {
      break;
    }
  }
  return result;
}

@Injectable({ providedIn: 'root' })
export class WatchlistService {
  private readonly itemsSig = signal<WatchlistItem[]>(
    sanitizeList(readStorage<unknown>(WATCHLIST_KEY, []))
  );

  readonly items = this.itemsSig.asReadonly();
  readonly count = computed(() => this.itemsSig().length);

  constructor() {
    const destroyRef = inject(DestroyRef);
    if (typeof window !== 'undefined') {
      const listener = (event: StorageEvent): void => {
        if (event.key === WATCHLIST_KEY) {
          this.itemsSig.set(sanitizeList(readStorage<unknown>(WATCHLIST_KEY, [])));
        }
      };
      window.addEventListener('storage', listener);
      destroyRef.onDestroy(() => window.removeEventListener('storage', listener));
    }
  }

  has(cityId: string, eventId: string): boolean {
    return this.itemsSig().some(
      (item) => item.cityId === cityId && item.eventId === eventId
    );
  }

  /** Retorna `true` quando o filme foi adicionado e `false` quando removido. */
  toggle(input: WatchlistInput): boolean {
    if (this.has(input.cityId, input.eventId)) {
      this.remove(input.cityId, input.eventId);
      return false;
    }
    const item: WatchlistItem = {
      ...input,
      addedAt: Date.now(),
      lastSeenMinPrice: null,
      lastPriceCheckedAt: null,
    };
    this.persist([item, ...this.itemsSig()].slice(0, MAX_ITEMS));
    return true;
  }

  remove(cityId: string, eventId: string): void {
    this.persist(
      this.itemsSig().filter(
        (item) => !(item.cityId === cityId && item.eventId === eventId)
      )
    );
  }

  clear(): void {
    this.persist([]);
  }

  /**
   * Registra o menor preço observado para um filme favoritado.
   * Retorna a notificação quando houve queda em relação ao último valor salvo.
   */
  recordMinPrice(
    cityId: string,
    eventId: string,
    minPrice: number | null,
    checkedAt: number = Date.now()
  ): PriceDropNotice | null {
    if (minPrice === null || !Number.isFinite(minPrice) || minPrice <= 0) {
      return null;
    }
    const items = this.itemsSig();
    const index = items.findIndex(
      (item) => item.cityId === cityId && item.eventId === eventId
    );
    if (index < 0) {
      return null;
    }

    const current = items[index];
    const previous = current.lastSeenMinPrice;
    const updated: WatchlistItem = {
      ...current,
      // Mantém o menor preço histórico quando o valor atual é maior: um filtro
      // parcial pode ter carregado só sessões mais caras.
      lastSeenMinPrice:
        previous === null ? minPrice : Math.min(previous, minPrice),
      lastPriceCheckedAt: checkedAt,
    };
    const next = [...items];
    next[index] = updated;
    this.persist(next);

    if (previous !== null && minPrice < previous) {
      return { item: updated, previousPrice: previous, newPrice: minPrice };
    }
    return null;
  }

  private persist(items: WatchlistItem[]): void {
    const clean = sanitizeList(items);
    this.itemsSig.set(clean);
    writeStorage(WATCHLIST_KEY, clean);
  }
}
