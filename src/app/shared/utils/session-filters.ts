import { ParamMap, Params } from '@angular/router';
import {
  isTimeFilterActive,
  LanguageKind,
  languageKindFromLabel,
  normalizeText,
  parseTimeToMinutes,
  TimeFilterMode,
} from './ingresso.utils';
import { SessionViewModel } from '../interfaces/sessionsPayload.interface';
import { DEFAULT_TIME_ZONE, isSessionInFuture } from './date-time.utils';

export type SessionSort = 'preco' | 'horario' | 'cinema';

export interface SessionFilters {
  day: string | null;
  theater: string | null;
  timeMode: TimeFilterMode;
  timeStart: string;
  timeEnd: string;
  language: LanguageKind | '';
  format: string;
  sort: SessionSort;
  fromNow: boolean;
  showAll: boolean;
}

export const DEFAULT_SESSION_FILTERS: SessionFilters = {
  day: null,
  theater: null,
  timeMode: 'none',
  timeStart: '',
  timeEnd: '',
  language: '',
  format: '',
  sort: 'preco',
  fromNow: false,
  showAll: false,
};

const TIME_MODES: readonly TimeFilterMode[] = ['none', 'from', 'before', 'between', 'exact'];
const SORTS: readonly SessionSort[] = ['preco', 'horario', 'cinema'];
const LANGUAGES: readonly LanguageKind[] = ['dublado', 'legendado', 'original'];

function isValidDateKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function parseSessionFilters(params: ParamMap): SessionFilters {
  const rawDay = (params.get('dia') ?? '').trim();
  const day = isValidDateKey(rawDay) ? rawDay : null;

  const rawTheater = (params.get('cinema') ?? '').trim();
  const theater = rawTheater || null;

  const rawMode = (params.get('horario') ?? 'none') as TimeFilterMode;
  const timeMode: TimeFilterMode = TIME_MODES.includes(rawMode) ? rawMode : 'none';
  const rawStart = (params.get('de') ?? '').trim();
  const rawEnd = (params.get('ate') ?? '').trim();
  const timeStart = parseTimeToMinutes(rawStart) !== null ? rawStart : '';
  const timeEnd = timeMode === 'between' && parseTimeToMinutes(rawEnd) !== null ? rawEnd : '';

  const rawLanguage = (params.get('idioma') ?? '').trim() as LanguageKind;
  const language: LanguageKind | '' = LANGUAGES.includes(rawLanguage) ? rawLanguage : '';

  const rawFormat = (params.get('formato') ?? '').trim();
  const format = rawFormat;

  const rawSort = (params.get('ordem') ?? 'preco') as SessionSort;
  const sort: SessionSort = SORTS.includes(rawSort) ? rawSort : 'preco';

  const fromNow = params.get('agora') === '1';
  const showAll = params.get('todas') === '1';

  return {
    day,
    theater,
    timeMode,
    timeStart,
    timeEnd,
    language,
    format,
    sort,
    fromNow,
    showAll,
  };
}

export function sessionFiltersToQuery(filters: SessionFilters): Params {
  const params: Params = {};

  if (filters.day) {
    params['dia'] = filters.day;
  }
  if (filters.theater) {
    params['cinema'] = filters.theater;
  }
  if (filters.timeMode !== 'none') {
    params['horario'] = filters.timeMode;
    if (filters.timeStart) {
      params['de'] = filters.timeStart;
    }
    if (filters.timeMode === 'between' && filters.timeEnd) {
      params['ate'] = filters.timeEnd;
    }
  }
  if (filters.language) {
    params['idioma'] = filters.language;
  }
  if (filters.format) {
    params['formato'] = filters.format;
  }
  if (filters.sort !== 'preco') {
    params['ordem'] = filters.sort;
  }
  if (filters.fromNow) {
    params['agora'] = '1';
  }
  if (filters.showAll) {
    params['todas'] = '1';
  }

  return params;
}

/** Filtros que restringem o conjunto de sessões (não incluem ordenação). */
export function hasActiveSessionFilters(filters: SessionFilters): boolean {
  return (
    filters.day !== null ||
    filters.theater !== null ||
    isTimeFilterActive(filters.timeMode, filters.timeStart, filters.timeEnd) ||
    filters.language !== '' ||
    filters.format !== '' ||
    filters.fromNow
  );
}

/** Qualquer controle diferente do padrão, inclusive ordenação e "mostrar todas". */
export function hasNonDefaultControls(filters: SessionFilters): boolean {
  return hasActiveSessionFilters(filters) || filters.sort !== 'preco' || filters.showAll;
}

export function sessionMatchesFilters(
  session: SessionViewModel,
  filters: SessionFilters,
  timeZone: string = DEFAULT_TIME_ZONE,
  now: Date = new Date()
): boolean {
  if (filters.day && session.dateKey !== filters.day) {
    return false;
  }
  if (filters.theater && session.theaterId !== filters.theater) {
    return false;
  }
  if (isTimeFilterActive(filters.timeMode, filters.timeStart, filters.timeEnd)) {
    const startMinutes = parseTimeToMinutes(filters.timeStart);
    const sessionMinutes = parseTimeToMinutes(session.time);
    if (startMinutes === null || sessionMinutes === null) {
      return false;
    }
    switch (filters.timeMode) {
      case 'from':
        if (sessionMinutes < startMinutes) {
          return false;
        }
        break;
      case 'before':
        if (sessionMinutes >= startMinutes) {
          return false;
        }
        break;
      case 'exact':
        if (sessionMinutes !== startMinutes) {
          return false;
        }
        break;
      case 'between': {
        const endMinutes = parseTimeToMinutes(filters.timeEnd);
        if (endMinutes === null) {
          break;
        }
        const lo = Math.min(startMinutes, endMinutes);
        const hi = Math.max(startMinutes, endMinutes);
        if (sessionMinutes < lo || sessionMinutes > hi) {
          return false;
        }
        break;
      }
      default:
        break;
    }
  }
  if (filters.language) {
    const kind = session.languageKind ?? languageKindFromLabel(session.language);
    if (kind !== filters.language) {
      return false;
    }
  }
  if (filters.format) {
    const wanted = normalizeText(filters.format);
    const hasFormat = session.types.some((type) => normalizeText(type) === wanted);
    if (!hasFormat) {
      return false;
    }
  }
  if (filters.fromNow && !isSessionInFuture(session.dateKey, session.time, timeZone, now)) {
    return false;
  }
  return true;
}

export function compareSessions(
  a: SessionViewModel,
  b: SessionViewModel,
  sort: SessionSort = 'preco'
): number {
  if (a.enabled !== b.enabled) {
    return a.enabled ? -1 : 1;
  }

  const priceA = a.fullPrice ?? a.fromPrice ?? Number.POSITIVE_INFINITY;
  const priceB = b.fullPrice ?? b.fromPrice ?? Number.POSITIVE_INFINITY;

  switch (sort) {
    case 'horario':
      return (
        a.dateKey.localeCompare(b.dateKey) ||
        a.time.localeCompare(b.time) ||
        a.theaterName.localeCompare(b.theaterName, 'pt-BR') ||
        priceA - priceB
      );
    case 'cinema':
      return (
        a.theaterName.localeCompare(b.theaterName, 'pt-BR') ||
        a.dateKey.localeCompare(b.dateKey) ||
        a.time.localeCompare(b.time) ||
        priceA - priceB
      );
    case 'preco':
    default:
      if (priceA !== priceB) {
        return priceA - priceB;
      }
      return (
        a.dateKey.localeCompare(b.dateKey) ||
        a.time.localeCompare(b.time) ||
        a.theaterName.localeCompare(b.theaterName, 'pt-BR')
      );
  }
}
