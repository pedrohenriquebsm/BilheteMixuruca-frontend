import { DEFAULT_TIME_ZONE, addMinutesToWallDateTime, toCompactDateTime } from './date-time.utils';

export interface CalendarEventInput {
  uid: string;
  title: string;
  dateKey: string;
  time: string;
  timeZone?: string | null;
  durationMinutes?: number | null;
  location?: string | null;
  description?: string | null;
  url?: string | null;
}

export const DEFAULT_MOVIE_DURATION_MINUTES = 120;

/** Converte `duration` da API (minutos em texto ou texto já formatado) em minutos. */
export function parseDurationMinutes(duration?: string | null): number | null {
  if (!duration) {
    return null;
  }
  const trimmed = duration.trim();
  const numeric = /^(\d{2,3})$/.exec(trimmed);
  if (numeric) {
    const minutes = Number(numeric[1]);
    return Number.isFinite(minutes) && minutes > 0 ? minutes : null;
  }
  const hoursMatch = /(\d+)\s*h/i.exec(trimmed);
  const minutesMatch = /(\d+)\s*(?:min|m)\b/i.exec(trimmed);
  if (hoursMatch || minutesMatch) {
    const hours = hoursMatch ? Number(hoursMatch[1]) : 0;
    const minutes = minutesMatch ? Number(minutesMatch[1]) : 0;
    const total = hours * 60 + minutes;
    return total > 0 ? total : null;
  }
  return null;
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Dobra linhas longas em 75 caracteres (RFC 5545). A dobra é feita por caractere,
 * o que mantém o conteúdo válido para os leitores de calendário mais comuns.
 */
export function foldIcsLine(line: string): string {
  if (line.length <= 75) {
    return line;
  }
  const chunks: string[] = [];
  let current = line.slice(0, 75);
  let rest = line.slice(75);
  chunks.push(current);
  while (rest.length > 0) {
    current = rest.slice(0, 74);
    rest = rest.slice(74);
    chunks.push(` ${current}`);
  }
  return chunks.join('\r\n');
}

function formatUtcStamp(date: Date): string {
  const pad = (value: number) => `${value}`.padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function resolveCalendarDuration(durationMinutes?: number | null): number {
  if (durationMinutes && Number.isFinite(durationMinutes) && durationMinutes > 0) {
    return durationMinutes;
  }
  return DEFAULT_MOVIE_DURATION_MINUTES;
}

export function buildIcsEvent(input: CalendarEventInput, now: Date = new Date()): string | null {
  const start = toCompactDateTime(input.dateKey, input.time);
  if (!start) {
    return null;
  }

  const duration = resolveCalendarDuration(input.durationMinutes);
  const endParts = addMinutesToWallDateTime(input.dateKey, input.time, duration);
  const end = endParts ? toCompactDateTime(endParts.dateKey, endParts.time) : null;
  const timeZone = input.timeZone || DEFAULT_TIME_ZONE;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bilhete Mixuruca//Sessoes//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(input.uid)}`,
    `DTSTAMP:${formatUtcStamp(now)}`,
    `DTSTART;TZID=${timeZone}:${start}`,
  ];

  if (end) {
    lines.push(`DTEND;TZID=${timeZone}:${end}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(input.title)}`);

  if (input.location) {
    lines.push(`LOCATION:${escapeIcsText(input.location)}`);
  }
  if (input.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(input.description)}`);
  }
  if (input.url) {
    lines.push(`URL:${escapeIcsText(input.url)}`);
  }

  lines.push('END:VEVENT', 'END:VCALENDAR');

  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function buildGoogleCalendarUrl(input: CalendarEventInput): string | null {
  const start = toCompactDateTime(input.dateKey, input.time);
  if (!start) {
    return null;
  }

  const duration = resolveCalendarDuration(input.durationMinutes);
  const endParts = addMinutesToWallDateTime(input.dateKey, input.time, duration);
  const end = endParts ? toCompactDateTime(endParts.dateKey, endParts.time) : null;
  if (!end) {
    return null;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: input.title,
    dates: `${start}/${end}`,
    ctz: input.timeZone || DEFAULT_TIME_ZONE,
  });

  if (input.description) {
    params.set('details', input.description);
  }
  if (input.location) {
    params.set('location', input.location);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
