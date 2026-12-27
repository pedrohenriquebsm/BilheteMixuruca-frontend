import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { environment } from '../../../../environments/environment';

import { ConsentService } from '../../services/consent.service';
import { PrivacidadeComponent } from './privacidade.component';

describe('PrivacidadeComponent', () => {
  const originalAnalyticsDomain = environment.ANALYTICS_DOMAIN;
  let fixture: ComponentFixture<PrivacidadeComponent>;
  let consent: ConsentService;

  function create(domain: string): void {
    environment.ANALYTICS_DOMAIN = domain;
    TestBed.configureTestingModule({
      imports: [PrivacidadeComponent],
      providers: [provideRouter([])],
    });
    consent = TestBed.inject(ConsentService);
    fixture = TestBed.createComponent(PrivacidadeComponent);
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    environment.ANALYTICS_DOMAIN = originalAnalyticsDomain;
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  beforeEach(() => localStorage.clear());

  it('explains local storage keys, geolocation, push and LGPD rights', () => {
    create('analytics.example.test');
    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent as string;

    expect(text).toContain('Última atualização: 27/12/2026');
    for (const key of [
      'bm:theme',
      'bm:selectedCity',
      'bm:recentCities',
      'bm:watchlist',
      'bm:consent',
      'bm:cache:*',
      'bm:installDismissed',
    ]) {
      expect(text).toContain(key);
    }
    expect(text).toContain('As coordenadas não são enviadas');
    expect(text).toContain('assinatura técnica de notificações');
    expect(text).toContain('LGPD');
    expect(root.querySelector('a[href^="mailto:privacidade@"]')).toBeTruthy();
    expect(root.querySelector('a[href="/favoritos"]')).toBeTruthy();
    expect(text).toContain('Somente com o seu consentimento');
    expect(TestBed.inject(Title).getTitle()).toContain('Privacidade e seus dados');
  });

  it('says no third-party analytics is configured when domain is empty', () => {
    create('');
    expect(fixture.nativeElement.textContent).toContain(
      'nenhuma ferramenta de análise de terceiros está configurada'
    );
  });

  it('persists consent changes from the policy controls', () => {
    create('analytics.example.test');
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ) as HTMLButtonElement[];
    const accept = buttons.find((button) =>
      button.textContent?.includes('Aceitar análises')
    )!;
    const deny = buttons.find((button) =>
      button.textContent?.includes('Recusar análises')
    )!;

    accept.click();
    fixture.detectChanges();
    expect(consent.status()).toBe('granted');
    expect(fixture.nativeElement.textContent).toContain('análises aceitas');

    deny.click();
    fixture.detectChanges();
    expect(consent.status()).toBe('denied');
    expect(fixture.nativeElement.textContent).toContain('análises recusadas');
  });
});
