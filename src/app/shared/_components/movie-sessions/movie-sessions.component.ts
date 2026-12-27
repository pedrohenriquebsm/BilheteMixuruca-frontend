import { CurrencyPipe } from '@angular/common';
import {
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
  viewChild,
} from '@angular/core';
import type { PriceStatus } from '../../interfaces/sessionsPayload.interface';
import { AnalyticsService } from '../../services/analytics.service';
import { CalendarService } from '../../services/calendar.service';
import { ShareService } from '../../services/share.service';
import { ToastService } from '../../services/toast.service';
import { AppDialogComponent } from '../../ui/dialog/app-dialog.component';
import {
  CalendarEventInput,
  buildIcsEvent,
} from '../../utils/calendar.utils';

@Component({
  selector: 'app-movie-sessions',
  imports: [CurrencyPipe, AppDialogComponent],
  templateUrl: './movie-sessions.component.html',
  styleUrl: './movie-sessions.component.css',
})
export class MovieSessionsComponent {
  @Input() cinemaName: string = 'Nome';
  @Input() room: string = '';
  @Input() horario: string = '00:00';
  @Input() data: string = 'dd-mm-yyyy';
  @Input() diaSemana: string = 'n-feira';
  @Input() fullPrice: number | null = null;
  @Input() halfPrice: number | null = null;
  @Input() priceLabel: string = 'Inteira';
  @Input() pricePending: boolean = false;
  @Input() priceStatus: PriceStatus | null = null;
  @Input() priceFetchedAt: number | null = null;
  @Input() link: string | null = null;
  @Input() enabled: boolean = true;
  @Input() blockMessage: string = '';
  @Input() types: string[] = [];
  @Input() isMidnight: boolean = false;
  @Input() midnightMessage: string = '';
  @Input() isCheapest: boolean = false;
  @Input() address: string = '';
  @Input() mapsUrl: string | null = null;
  @Input() wazeUrl: string | null = null;
  @Input() shareUrl: string | null = null;
  @Input() movieTitle: string = '';
  @Input() dateKey: string = '';
  @Input() durationMinutes: number | null = null;
  @Input() timeZone: string = 'America/Sao_Paulo';
  @Input() offline: boolean = false;

  @Output() click = new EventEmitter<void>();
  @Output() retry = new EventEmitter<void>();

  private readonly shareService = inject(ShareService);
  private readonly calendarService = inject(CalendarService);
  private readonly toast = inject(ToastService);
  private readonly analytics = inject(AnalyticsService);

  private readonly calendarDialog = viewChild<AppDialogComponent>('calendarDialog');
  private readonly halfHelpDialog = viewChild<AppDialogComponent>('halfHelpDialog');

  expanded = false;
  sharing = false;

  get status(): PriceStatus {
    if (this.priceStatus) {
      return this.priceStatus;
    }
    if (this.pricePending) {
      return 'loading';
    }
    if (!this.enabled) {
      return 'idle';
    }
    return this.fullPrice !== null ? 'loaded' : 'unavailable';
  }

  toggleDetails(): void {
    this.expanded = !this.expanded;
  }

  onClick(): void {
    this.click.emit();
  }

  onRetry(): void {
    this.retry.emit();
  }

  openCalendar(): void {
    if (!this.canBuildCalendar()) {
      this.toast.error('Não há data e horário válidos para esta sessão.');
      return;
    }
    this.calendarDialog()?.open();
  }

  closeCalendar(): void {
    this.calendarDialog()?.close();
  }

  openHalfHelp(): void {
    this.halfHelpDialog()?.open();
  }

  closeHalfHelp(): void {
    this.halfHelpDialog()?.close();
  }

  downloadCalendar(): void {
    const input = this.buildCalendarInput();
    if (!input || !buildIcsEvent(input)) {
      this.toast.error('Não foi possível gerar o arquivo do calendário.');
      return;
    }
    const ok = this.calendarService.downloadIcs(input);
    if (ok) {
      this.analytics.track('calendar_clicked', { provider: 'ics', eventId: this.shareUrl ?? '' });
      this.toast.success('Convite .ics baixado.');
      this.closeCalendar();
    } else {
      this.toast.error('Não foi possível baixar o arquivo do calendário.');
    }
  }

  openGoogleCalendar(): void {
    const input = this.buildCalendarInput();
    if (!input) {
      this.toast.error('Não há data e horário válidos para esta sessão.');
      return;
    }
    const ok = this.calendarService.openGoogleCalendar(input);
    if (ok) {
      this.analytics.track('calendar_clicked', { provider: 'google' });
      this.closeCalendar();
    } else {
      this.toast.error('Não foi possível abrir o Google Calendar.');
    }
  }

  async shareSession(): Promise<void> {
    if (this.sharing) {
      return;
    }
    const url = this.shareUrl || (typeof window !== 'undefined' ? window.location.href : '');
    if (!url) {
      this.toast.error('Link da sessão indisponível.');
      return;
    }

    this.sharing = true;
    try {
      const title = this.movieTitle
        ? `${this.movieTitle} — ${this.horario} em ${this.cinemaName}`
        : `Sessão de cinema às ${this.horario} em ${this.cinemaName}`;
      const text = `${this.diaSemana}, ${this.data} às ${this.horario} — ${this.cinemaName}`;
      const outcome = await this.shareService.share({ title, text, url });
      this.analytics.track('share_clicked', { scope: 'session', result: outcome });
      if (outcome === 'shared') {
        this.toast.info('Sessão compartilhada.');
      } else if (outcome === 'copied') {
        this.toast.success('Link da sessão copiado.');
      } else if (outcome === 'whatsapp') {
        this.toast.info('Abrindo compartilhamento no WhatsApp.');
      } else if (outcome === 'failed') {
        this.toast.error('Não foi possível compartilhar o link.');
      }
    } finally {
      this.sharing = false;
    }
  }

  private canBuildCalendar(): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(this.dateKey.trim()) && !!this.horario.trim();
  }

  private buildCalendarInput(): CalendarEventInput | null {
    if (!this.canBuildCalendar()) {
      return null;
    }
    const location = [this.cinemaName, this.address].filter((part) => part?.trim()).join(' — ');
    const title = this.movieTitle
      ? `${this.movieTitle} — sessão ${this.horario}`
      : `Sessão de cinema — ${this.horario}`;
    const descriptionParts = [
      `Sessão em ${this.cinemaName}${this.room ? ` (${this.room})` : ''}.`,
      'Preço de bilheteria/totem, sem taxa de serviço.',
    ];
    if (this.shareUrl) {
      descriptionParts.push(this.shareUrl);
    }
    return {
      uid: `sessao-${this.dateKey}-${this.timeValue()}-${this.cinemaName}@bilhetemixuruca`,
      title,
      dateKey: this.dateKey.trim(),
      time: this.horario.trim(),
      timeZone: this.timeZone,
      durationMinutes: this.durationMinutes,
      location,
      description: descriptionParts.join(' '),
      url: this.shareUrl ?? '',
    };
  }

  private timeValue(): string {
    return this.horario.replace(/[^0-9]/g, '').slice(0, 4) || '0000';
  }
}
