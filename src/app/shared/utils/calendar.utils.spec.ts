import {
  buildGoogleCalendarUrl,
  buildIcsEvent,
  escapeIcsText,
  foldIcsLine,
  parseDurationMinutes,
  resolveCalendarDuration,
} from './calendar.utils';

const baseInput = {
  uid: 'sessao-2026-12-27-1800@bilhetemixuruca',
  title: 'Filme; teste, especial',
  dateKey: '2026-12-27',
  time: '18:00',
  timeZone: 'America/Sao_Paulo',
  durationMinutes: 90,
  location: 'Cinema A; Sala 1, Rua X',
  description: 'Linha 1\nLinha 2 com \\ barra',
  url: 'https://bilhetemixuruca.pages.dev/filmes/1/sessoes/2/filme?sessao=s1',
};

describe('calendar.utils', () => {
  it('interpreta duração numérica e texto', () => {
    expect(parseDurationMinutes('165')).toBe(165);
    expect(parseDurationMinutes('2h 10min')).toBe(130);
    expect(parseDurationMinutes('45min')).toBe(45);
    expect(parseDurationMinutes('')).toBeNull();
    expect(parseDurationMinutes('sem duração')).toBeNull();
    expect(resolveCalendarDuration(null)).toBe(120);
    expect(resolveCalendarDuration(0)).toBe(120);
    expect(resolveCalendarDuration(95)).toBe(95);
  });

  it('escapa caracteres especiais do ICS', () => {
    expect(escapeIcsText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
  });

  it('dobra linhas longas com CRLF e espaço de continuação', () => {
    const long = 'x'.repeat(160);
    const folded = foldIcsLine(long);
    const lines = folded.split('\r\n');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines[0].length).toBeLessThanOrEqual(75);
    lines.slice(1).forEach((line) => {
      expect(line.startsWith(' ')).toBeTrue();
      expect(line.length).toBeLessThanOrEqual(75);
    });
    expect(lines.join('').replace(/\s/g, '')).toBe(long);
    expect(foldIcsLine('curta')).toBe('curta');
  });

  it('gera VCALENDAR/VEVENT com CRLF, TZID e término calculado', () => {
    const ics = buildIcsEvent(baseInput, new Date('2026-12-27T12:00:00.000Z'));
    expect(ics).not.toBeNull();
    expect(ics!.endsWith('\r\n')).toBeTrue();
    expect(ics!.split('\r\n').length).toBeGreaterThan(10);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DTSTAMP:20261227T120000Z');
    expect(ics).toContain('DTSTART;TZID=America/Sao_Paulo:20261227T180000');
    expect(ics).toContain('DTEND;TZID=America/Sao_Paulo:20261227T193000');
    expect(ics).toContain('SUMMARY:Filme\\; teste\\, especial');
    expect(ics).toContain('LOCATION:Cinema A\\; Sala 1\\, Rua X');
    expect(ics).toContain('Linha 1\\nLinha 2 com \\\\ barra');
    expect(ics).toContain('END:VEVENT');
  });

  it('usa duração padrão de 2h quando não informada e lida com virada de dia', () => {
    const ics = buildIcsEvent({ ...baseInput, time: '23:30', durationMinutes: 90 });
    expect(ics).toContain('DTEND;TZID=America/Sao_Paulo:20261228T010000');

    const fallback = buildIcsEvent({ ...baseInput, durationMinutes: null });
    expect(fallback).toContain('DTEND;TZID=America/Sao_Paulo:20261227T200000');
  });

  it('retorna null para data ou horário inválidos', () => {
    expect(buildIcsEvent({ ...baseInput, dateKey: '27/12/2026' })).toBeNull();
    expect(buildIcsEvent({ ...baseInput, time: '25:00' })).toBeNull();
    expect(buildGoogleCalendarUrl({ ...baseInput, dateKey: '' })).toBeNull();
  });

  it('monta URL do Google Calendar codificada com fuso', () => {
    const raw = buildGoogleCalendarUrl(baseInput);
    expect(raw).not.toBeNull();
    const url = new URL(raw!);
    expect(url.origin + url.pathname).toBe(
      'https://calendar.google.com/calendar/render'
    );
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe(baseInput.title);
    expect(url.searchParams.get('dates')).toBe('20261227T180000/20261227T193000');
    expect(url.searchParams.get('ctz')).toBe('America/Sao_Paulo');
    expect(url.searchParams.get('location')).toBe(baseInput.location);
    expect(url.searchParams.get('details')).toBe(baseInput.description);
  });
});
