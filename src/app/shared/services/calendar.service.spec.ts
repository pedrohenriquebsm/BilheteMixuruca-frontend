import { TestBed } from '@angular/core/testing';

import { CalendarService } from './calendar.service';

const input = {
  uid: 'sessao-2026-12-27-1800@bilhetemixuruca',
  title: 'Filme Ação',
  dateKey: '2026-12-27',
  time: '18:00',
  timeZone: 'America/Sao_Paulo',
  durationMinutes: 100,
  location: 'Cinema X - Rua A, 10',
  description: 'Sessão de cinema',
  url: 'https://bilhetemixuruca.pages.dev/filmes/1/sessoes/2/filme',
};

describe('CalendarService', () => {
  let service: CalendarService;

  beforeEach(() => {
    jasmine.clock().install();
    service = TestBed.inject(CalendarService);
  });

  afterEach(() => {
    jasmine.clock().uninstall();
  });

  it('exposes generated ICS and Google Calendar URL content', () => {
    const ics = service.icsContent(input);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;TZID=America/Sao_Paulo:20261227T180000');
    expect(ics).toContain('DTEND;TZID=America/Sao_Paulo:20261227T194000');

    const url = service.googleCalendarUrl(input);
    expect(url).toContain('https://calendar.google.com/calendar/render?');
    expect(url).toContain('action=TEMPLATE');
    expect(service.icsContent({ ...input, dateKey: '' })).toBeNull();
    expect(service.googleCalendarUrl({ ...input, time: '' })).toBeNull();
  });

  it('downloads an ICS file using a temporary anchor', () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const createObjectURL = jasmine
      .createSpy('createObjectURL')
      .and.returnValue('blob:test-url');
    const revokeObjectURL = jasmine.createSpy('revokeObjectURL');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const downloads: string[] = [];
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (
      this: HTMLAnchorElement
    ) {
      downloads.push(this.download);
    });
    try {
      expect(service.downloadIcs(input)).toBeTrue();
      expect(createObjectURL).toHaveBeenCalled();
      expect(downloads).toEqual(['sessao-filme-acao-2026-12-27.ics']);
      jasmine.clock().tick(1000);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-url');
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('opens Google Calendar safely in a new tab', () => {
    const open = spyOn(window, 'open');
    expect(service.openGoogleCalendar(input)).toBeTrue();
    expect(open).toHaveBeenCalled();
    const [url, target, features] = open.calls.mostRecent().args;
    expect(String(url)).toContain('calendar.google.com');
    expect(target).toBe('_blank');
    expect(features).toContain('noopener');
    expect(service.openGoogleCalendar({ ...input, dateKey: '' })).toBeFalse();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('returns false when URL APIs are unavailable or invalid', () => {
    const originalCreate = URL.createObjectURL;
    URL.createObjectURL = undefined as unknown as typeof URL.createObjectURL;
    try {
      expect(service.downloadIcs(input)).toBeFalse();
      expect(service.downloadIcs({ ...input, dateKey: '' })).toBeFalse();
    } finally {
      URL.createObjectURL = originalCreate;
    }
  });
});
