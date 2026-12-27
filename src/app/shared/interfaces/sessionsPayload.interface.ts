import type { LanguageKind } from '../utils/ingresso.utils';

export type SessionPriceKind = 'inteira' | 'promocional' | 'indisponivel';

export type PriceStatus = 'idle' | 'loading' | 'loaded' | 'error' | 'unavailable';

/**
 * Sessão já normalizada para a interface.
 * `fullPrice`/`halfPrice` são valores de bilheteria (sem taxa).
 */
export interface SessionViewModel {
  id: string;
  sectionId: string | null;
  theaterId: string;
  theaterName: string;
  theaterAddress: string;
  theaterSiteUrl: string | null;
  theaterLat: number | null;
  theaterLng: number | null;
  room: string;
  dateKey: string;
  dateFormatted: string;
  dayOfWeek: string;
  isToday: boolean;
  time: string;
  enabled: boolean;
  blockMessage: string;
  buyUrl: string | null;
  types: string[];
  language: string | null;
  languageKind: LanguageKind | null;
  isMidnight: boolean;
  midnightMessage: string;
  /** Apenas heurística para escolher candidatos. Nunca exibir este valor. */
  priceHint: number | null;
  fullPrice: number | null;
  halfPrice: number | null;
  fromPrice: number | null;
  priceKind: SessionPriceKind;
  priceLoaded: boolean;
  priceStatus: PriceStatus;
  priceFetchedAt: number | null;
}

export interface SessionDayView {
  key: string;
  dateFormatted: string;
  dayOfWeek: string;
  isToday: boolean;
}

/** @deprecated Use `SessionViewModel`. */
export type SessionsPayload = SessionViewModel;
