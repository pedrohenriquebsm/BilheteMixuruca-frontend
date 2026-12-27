export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

export interface ZonedDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function parseDateKey(dateKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return { year, month, day };
}

function parseWallTime(time: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time.trim());
  if (!match) {
    return null;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

export function getZonedParts(
  date: Date,
  timeZone: string = DEFAULT_TIME_ZONE
): ZonedDateTimeParts {
  const safeTimeZone = timeZone || DEFAULT_TIME_ZONE;
  let formatter: Intl.DateTimeFormat;

  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTimeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: DEFAULT_TIME_ZONE,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  return {
    year: Number(map['year']),
    month: Number(map['month']),
    day: Number(map['day']),
    hour: Number(map['hour']),
    minute: Number(map['minute']),
    second: Number(map['second']),
  };
}

export function getZonedDateKey(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE
): string {
  const parts = getZonedParts(date, timeZone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  return asUtc - date.getTime();
}

/**
 * Converte uma data/hora local no fuso informado para o instante UTC.
 * Retorna `null` quando a data ou o horário são inválidos.
 */
export function zonedDateTimeToUtc(
  dateKey: string,
  time: string,
  timeZone: string = DEFAULT_TIME_ZONE
): Date | null {
  const date = parseDateKey(dateKey);
  const wall = parseWallTime(time);
  if (!date || !wall) {
    return null;
  }

  const guess = Date.UTC(date.year, date.month - 1, date.day, wall.hour, wall.minute, 0);
  let offset = getTimeZoneOffsetMs(new Date(guess), timeZone);
  let result = guess - offset;
  // Segunda passada cobre mudanças de offset (horário de verão histórico).
  offset = getTimeZoneOffsetMs(new Date(result), timeZone);
  result = guess - offset;

  return new Date(result);
}

export function isSessionInFuture(
  dateKey: string,
  time: string,
  timeZone: string = DEFAULT_TIME_ZONE,
  now: Date = new Date()
): boolean {
  const instant = zonedDateTimeToUtc(dateKey, time, timeZone);
  if (!instant) {
    return true;
  }
  return instant.getTime() >= now.getTime();
}

export interface WallDateTime {
  dateKey: string;
  time: string;
}

/** Soma minutos a uma data/hora de parede (sem conversão de fuso). */
export function addMinutesToWallDateTime(
  dateKey: string,
  time: string,
  minutes: number
): WallDateTime | null {
  const date = parseDateKey(dateKey);
  const wall = parseWallTime(time);
  if (!date || !wall) {
    return null;
  }

  const totalMinutes = wall.hour * 60 + wall.minute + minutes;
  const dayShift = Math.floor(totalMinutes / 1440);
  const normalizedMinutes = ((totalMinutes % 1440) + 1440) % 1440;
  const base = new Date(Date.UTC(date.year, date.month - 1, date.day + dayShift));

  return {
    dateKey: `${base.getUTCFullYear()}-${pad2(base.getUTCMonth() + 1)}-${pad2(base.getUTCDate())}`,
    time: `${pad2(Math.floor(normalizedMinutes / 60))}:${pad2(normalizedMinutes % 60)}`,
  };
}

/** Formato compacto `YYYYMMDDTHHmmss` usado em ICS/Google Calendar. */
export function toCompactDateTime(dateKey: string, time: string): string | null {
  const date = parseDateKey(dateKey);
  const wall = parseWallTime(time);
  if (!date || !wall) {
    return null;
  }
  return `${date.year}${pad2(date.month)}${pad2(date.day)}T${pad2(wall.hour)}${pad2(wall.minute)}00`;
}

/** `HH:mm` no fuso local do navegador. */
export function formatClockTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

/** `27/12 às 14:30` no fuso local do navegador. */
export function formatShortDateTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function formatDateKeyBr(dateKey: string): string {
  const date = parseDateKey(dateKey);
  if (!date) {
    return dateKey;
  }
  return `${pad2(date.day)}/${pad2(date.month)}/${date.year}`;
}
