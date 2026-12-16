export type SessionPriceKind = 'inteira' | 'promocional' | 'indisponivel';

/**
 * Sessão já normalizada para a interface.
 * `fullPrice`/`halfPrice` são valores de bilheteria (sem taxa).
 */
export interface SessionViewModel {
  id: string;
  sectionId: string | null;
  theaterId: string;
  theaterName: string;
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
  isMidnight: boolean;
  midnightMessage: string;
  /** Apenas heurística para escolher candidatos. Nunca exibir este valor. */
  priceHint: number | null;
  fullPrice: number | null;
  halfPrice: number | null;
  fromPrice: number | null;
  priceKind: SessionPriceKind;
  priceLoaded: boolean;
  expanded: boolean;
}

export interface SessionDayView {
  key: string;
  dateFormatted: string;
  dayOfWeek: string;
  isToday: boolean;
}

/** @deprecated Use `SessionViewModel`. */
export type SessionsPayload = SessionViewModel;
