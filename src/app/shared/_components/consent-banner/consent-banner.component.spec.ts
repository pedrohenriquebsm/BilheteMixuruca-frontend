import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';

import { ConsentBannerComponent } from './consent-banner.component';
import { ConsentService } from '../../services/consent.service';

describe('ConsentBannerComponent', () => {
  const originalDomain = environment.ANALYTICS_DOMAIN;
  let fixture: ComponentFixture<ConsentBannerComponent> | null = null;

  beforeEach(() => {
    localStorage.clear();
    environment.ANALYTICS_DOMAIN = 'analytics.example.test';
    TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [provideRouter([])],
    });
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = null;
    environment.ANALYTICS_DOMAIN = originalDomain;
    localStorage.clear();
  });

  it('shows accept/deny actions while consent is undecided', () => {
    fixture = TestBed.createComponent(ConsentBannerComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="region"]')).toBeTruthy();
    expect(root.textContent).toContain('Aceitar');
    expect(root.textContent).toContain('Recusar');
    expect(root.querySelector('a[href="/privacidade"]')).toBeTruthy();
  });

  it('persists accept and deny decisions from the banner buttons', () => {
    fixture = TestBed.createComponent(ConsentBannerComponent);
    const consent = TestBed.inject(ConsentService);
    fixture.detectChanges();
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ) as HTMLButtonElement[];
    const accept = buttons.find((button) => button.textContent?.includes('Aceitar'));
    accept!.click();
    fixture.detectChanges();

    expect(consent.status()).toBe('granted');
    expect(consent.analyticsAllowed()).toBeTrue();
    expect(fixture.nativeElement.querySelector('[role="region"]')).toBeNull();

    consent.reset();
    fixture.detectChanges();
    const deny = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ) as HTMLButtonElement[];
    deny
      .find((button) => button.textContent?.includes('Recusar'))!
      .click();
    fixture.detectChanges();
    expect(consent.status()).toBe('denied');
    expect(fixture.nativeElement.querySelector('[role="region"]')).toBeNull();
  });

  it('stays hidden when analytics is not configured', () => {
    environment.ANALYTICS_DOMAIN = '';
    fixture = TestBed.createComponent(ConsentBannerComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="region"]')).toBeNull();
  });
});
