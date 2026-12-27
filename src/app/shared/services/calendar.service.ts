import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import {
  CalendarEventInput,
  buildGoogleCalendarUrl,
  buildIcsEvent,
} from '../utils/calendar.utils';

@Injectable({ providedIn: 'root' })
export class CalendarService {
  private readonly document = inject(DOCUMENT);

  downloadIcs(input: CalendarEventInput): boolean {
    const ics = buildIcsEvent(input);
    if (!ics || typeof URL === 'undefined' || !URL.createObjectURL) {
      return false;
    }

    try {
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = this.fileName(input.title, input.dateKey);
      anchor.style.display = 'none';
      this.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch {
      return false;
    }
  }

  openGoogleCalendar(input: CalendarEventInput): boolean {
    const url = buildGoogleCalendarUrl(input);
    if (!url || typeof window === 'undefined') {
      return false;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }

  googleCalendarUrl(input: CalendarEventInput): string | null {
    return buildGoogleCalendarUrl(input);
  }

  icsContent(input: CalendarEventInput): string | null {
    return buildIcsEvent(input);
  }

  private fileName(title: string, dateKey: string): string {
    const slug = title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return `sessao-${slug || 'filme'}-${dateKey}.ics`;
  }
}
