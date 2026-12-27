import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AnalyticsService } from '../../services/analytics.service';
import { CalendarService } from '../../services/calendar.service';
import { ShareService } from '../../services/share.service';
import { ToastService } from '../../services/toast.service';
import { MovieSessionsComponent } from './movie-sessions.component';

registerLocaleData(localePt);

describe('MovieSessionsComponent', () => {
  let fixture: ComponentFixture<MovieSessionsComponent>;
  let component: MovieSessionsComponent;
  let toast: { success: jasmine.Spy; info: jasmine.Spy; error: jasmine.Spy };
  let share: { share: jasmine.Spy };
  let calendar: {
    downloadIcs: jasmine.Spy;
    openGoogleCalendar: jasmine.Spy;
  };
  let analytics: { track: jasmine.Spy };

  beforeEach(() => {
    localStorage.clear();
    toast = {
      success: jasmine.createSpy('success'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error'),
    };
    share = { share: jasmine.createSpy('share').and.resolveTo('copied') };
    calendar = {
      downloadIcs: jasmine.createSpy('downloadIcs').and.returnValue(true),
      openGoogleCalendar: jasmine
        .createSpy('openGoogleCalendar')
        .and.returnValue(true),
    };
    analytics = { track: jasmine.createSpy('track') };

    TestBed.configureTestingModule({
      imports: [MovieSessionsComponent],
      providers: [
        { provide: ToastService, useValue: toast },
        { provide: ShareService, useValue: share },
        { provide: CalendarService, useValue: calendar },
        { provide: AnalyticsService, useValue: analytics },
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    });
    fixture = TestBed.createComponent(MovieSessionsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cinemaName', 'Cinema Teste');
    fixture.componentRef.setInput('horario', '18:00');
    fixture.componentRef.setInput('diaSemana', 'domingo');
    fixture.componentRef.setInput('data', '27/12');
    fixture.componentRef.setInput('dateKey', '2026-12-27');
    fixture.componentRef.setInput('movieTitle', 'Filme Teste');
    fixture.componentRef.setInput('link', 'https://ingresso.example/checkout');
    fixture.componentRef.setInput('fullPrice', 40);
    fixture.componentRef.setInput('halfPrice', 20);
    fixture.componentRef.setInput('priceStatus', 'loaded');
    fixture.componentRef.setInput('isCheapest', true);
    fixture.componentRef.setInput('address', 'Rua A, 10 - Centro');
    fixture.componentRef.setInput('mapsUrl', 'https://maps.example/cinema');
    fixture.componentRef.setInput('wazeUrl', 'https://waze.example/cinema');
    fixture.componentRef.setInput('shareUrl', 'https://bilhetemixuruca.pages.dev/sessao');
    fixture.componentRef.setInput('durationMinutes', 100);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
  });

  function buttonByText(label: string): HTMLButtonElement | undefined {
    return Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ).find((button) => (button as HTMLButtonElement).textContent?.includes(label)) as
      | HTMLButtonElement
      | undefined;
  }

  it('shows the cheapest badge, box-office price and no service-fee wording', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Mais barato');
    expect(text).toMatch(/Inteira\s+R\$\s?40,00/);
    expect(text).toContain('Valor de bilheteria/totem, sem taxa de serviço.');
    expect(text).toContain('Cinema Teste');
    expect(text).toContain('18:00');
    expect(text).not.toContain('48,50');

    const buy = fixture.nativeElement.querySelector(
      'a.btn-primary'
    ) as HTMLAnchorElement;
    expect(buy.getAttribute('href')).toBe('https://ingresso.example/checkout');
    expect(buy.getAttribute('target')).toBe('_blank');
    const clickSpy = spyOn(component.click, 'emit');
    buy.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(clickSpy).toHaveBeenCalled();
  });

  it('expands half-price details, address, map links and half-price help', () => {
    expect(fixture.nativeElement.textContent).not.toContain('Quem tem direito?');
    buttonByText('Ver meia')!.click();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Meia');
    expect(text).toMatch(/R\$\s?20,00/);
    expect(text).toContain('Meia-entrada: consulte regras do cinema');
    expect(text).toContain('Rua A, 10 - Centro');
    const links = Array.from(
      fixture.nativeElement.querySelectorAll('a')
    ) as HTMLAnchorElement[];
    expect(links.some((link) => link.href.includes('maps.example'))).toBeTrue();
    expect(links.some((link) => link.href.includes('waze.example'))).toBeTrue();

    buttonByText('Quem tem direito?')!.click();
    fixture.detectChanges();
    const dialogs = Array.from(
      fixture.nativeElement.querySelectorAll('dialog')
    ) as HTMLDialogElement[];
    const openDialog = dialogs.find((dialog) => dialog.open);
    expect(openDialog).toBeTruthy();
    expect(openDialog!.textContent).toContain('Lei 12.933/2013');

    const close = Array.from(openDialog!.querySelectorAll('button')).find(
      (button) => button.textContent?.includes('Entendi')
    ) as HTMLButtonElement;
    close.click();
    fixture.detectChanges();
    expect(dialogs.some((dialog) => dialog.open)).toBeFalse();
  });

  it('renders loading, error, offline and unavailable states appropriately', () => {
    fixture.componentRef.setInput('priceStatus', 'loading');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Carregando preço...');

    fixture.componentRef.setInput('priceStatus', 'error');
    fixture.detectChanges();
    let text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Não foi possível carregar o preço');
    const retrySpy = spyOn(component.retry, 'emit');
    buttonByText('Tentar novamente')!.click();
    expect(retrySpy).toHaveBeenCalled();

    fixture.componentRef.setInput('offline', true);
    fixture.detectChanges();
    text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Preços indisponíveis sem conexão');
    expect(buttonByText('Tentar novamente')).toBeUndefined();

    fixture.componentRef.setInput('offline', false);
    fixture.componentRef.setInput('priceStatus', 'unavailable');
    fixture.componentRef.setInput('fullPrice', null);
    fixture.detectChanges();
    text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Preço indisponível');
    buttonByText('Ver meia')!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      'O cinema não informou os preços desta sessão.'
    );
    expect(fixture.nativeElement.textContent).not.toContain('Mais barato');
  });

  it('shows sold-out state, midnight notice and hides actions for disabled sessions', () => {
    fixture.componentRef.setInput('enabled', false);
    fixture.componentRef.setInput('link', null);
    fixture.componentRef.setInput('blockMessage', 'Sessão bloqueada');
    fixture.componentRef.setInput('isMidnight', true);
    fixture.componentRef.setInput('midnightMessage', 'Sessão de madrugada');
    fixture.componentRef.setInput('types', ['Legendado', '3D']);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Sessão esgotada');
    expect(text).toContain('Sessão bloqueada');
    expect(text).toContain('Sessão de madrugada');
    expect(text).toContain('Legendado');
    expect(text).toContain('3D');
    expect(buttonByText('Calendário')).toBeUndefined();
    expect(buttonByText('Ver meia')).toBeUndefined();
    expect(text).not.toContain('Mais barato');
  });

  it('shares a session and reports toast and analytics outcome', async () => {
    await component.shareSession();
    expect(share.share).toHaveBeenCalledWith(
      jasmine.objectContaining({
        url: 'https://bilhetemixuruca.pages.dev/sessao',
      })
    );
    expect(analytics.track).toHaveBeenCalledWith(
      'share_clicked',
      jasmine.objectContaining({ scope: 'session', result: 'copied' })
    );
    expect(toast.success).toHaveBeenCalledWith('Link da sessão copiado.');

    share.share.and.resolveTo('shared');
    await component.shareSession();
    expect(toast.info).toHaveBeenCalledWith('Sessão compartilhada.');

    share.share.and.resolveTo('failed');
    await component.shareSession();
    expect(toast.error).toHaveBeenCalledWith(
      'Não foi possível compartilhar o link.'
    );
  });

  it('opens the calendar dialog and downloads ICS / opens Google Calendar', () => {
    buttonByText('Calendário')!.click();
    fixture.detectChanges();
    let dialogs = Array.from(
      fixture.nativeElement.querySelectorAll('dialog')
    ) as HTMLDialogElement[];
    expect(dialogs.some((dialog) => dialog.open)).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('America/Sao_Paulo');

    buttonByText('Baixar .ics')!.click();
    expect(calendar.downloadIcs).toHaveBeenCalledWith(
      jasmine.objectContaining({
        dateKey: '2026-12-27',
        time: '18:00',
        timeZone: 'America/Sao_Paulo',
        durationMinutes: 100,
        title: 'Filme Teste — sessão 18:00',
        location: 'Cinema Teste — Rua A, 10 - Centro',
      })
    );
    expect(analytics.track).toHaveBeenCalledWith(
      'calendar_clicked',
      jasmine.objectContaining({ provider: 'ics' })
    );
    expect(toast.success).toHaveBeenCalledWith('Convite .ics baixado.');

    fixture.detectChanges();
    dialogs = Array.from(
      fixture.nativeElement.querySelectorAll('dialog')
    ) as HTMLDialogElement[];
    expect(dialogs.some((dialog) => dialog.open)).toBeFalse();

    buttonByText('Calendário')!.click();
    fixture.detectChanges();
    buttonByText('Google Calendar')!.click();
    expect(calendar.openGoogleCalendar).toHaveBeenCalled();
    expect(analytics.track).toHaveBeenCalledWith(
      'calendar_clicked',
      jasmine.objectContaining({ provider: 'google' })
    );
  });

  it('shows an error toast when calendar data is invalid', () => {
    fixture.componentRef.setInput('dateKey', '27/12/2026');
    fixture.detectChanges();
    buttonByText('Calendário')!.click();
    expect(toast.error).toHaveBeenCalledWith(
      'Não há data e horário válidos para esta sessão.'
    );
    expect(calendar.downloadIcs).not.toHaveBeenCalled();
  });
});
