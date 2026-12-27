import { Component, signal } from '@angular/core';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { BreadcrumbService } from '../../services/breadcrumb.service';
import { InstallPromptService } from '../../services/install-prompt.service';
import { ThemePreference, ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';
import { WatchlistService } from '../../services/watchlist.service';
import { AppHeaderComponent } from './app-header.component';

@Component({ template: '' })
class DummyRouteComponent {}

describe('AppHeaderComponent', () => {
  let fixture: ComponentFixture<AppHeaderComponent>;
  let breadcrumbs: BreadcrumbService;
  let theme: { preference: ReturnType<typeof signal<ThemePreference>>; setPreference: jasmine.Spy };
  let install: {
    showPrompt: ReturnType<typeof signal<boolean>>;
    promptInstall: jasmine.Spy;
    dismiss: jasmine.Spy;
  };
  let location: Location;
  let locationBack: jasmine.Spy;
  let toast: ToastService;

  beforeEach(() => {
    localStorage.clear();
    theme = {
      preference: signal<ThemePreference>('system'),
      setPreference: jasmine.createSpy('setPreference'),
    };
    install = {
      showPrompt: signal(false),
      promptInstall: jasmine.createSpy('promptInstall').and.resolveTo('accepted'),
      dismiss: jasmine.createSpy('dismiss'),
    };
    TestBed.configureTestingModule({
      imports: [AppHeaderComponent],
      providers: [
        provideRouter([{ path: 'filmes/:id', component: DummyRouteComponent }]),
        { provide: ThemeService, useValue: theme },
        { provide: InstallPromptService, useValue: install },
      ],
    });
    location = TestBed.inject(Location);
    locationBack = spyOn(location, 'back');
    breadcrumbs = TestBed.inject(BreadcrumbService);
    toast = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(AppHeaderComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
  });

  it('renders brand, favorites count and hides the back button on the home route', () => {
    const watchlist = TestBed.inject(WatchlistService);
    watchlist.toggle({
      cityId: '1',
      cityName: 'São Paulo',
      eventId: '10',
      urlKey: 'filme',
      title: 'Filme',
      posterUrl: '/poster.svg',
    });
    fixture.detectChanges();

    const favorites = fixture.nativeElement.querySelector(
      'a[aria-label="Favoritos"]'
    ) as HTMLAnchorElement;
    expect(favorites.getAttribute('href')).toBe('/favoritos');
    expect(favorites.textContent).toContain('1');
    expect(
      fixture.nativeElement.querySelector('a[href="/"]')?.textContent
    ).toContain('Bilhete Mixuruca');
    expect(
      fixture.nativeElement.querySelector('button[aria-label="Voltar"]')
    ).toBeNull();
  });

  it('shows the back button on inner routes', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/filmes/1');
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('button[aria-label="Voltar"]')
    ).toBeTruthy();
  });

  it('shows breadcrumbs and marks the last item as current page', () => {
    breadcrumbs.set([
      { label: 'Início', link: '/' },
      { label: 'São Paulo' },
      { label: 'Filmes em cartaz' },
    ]);
    fixture.detectChanges();

    const nav = fixture.nativeElement.querySelector(
      'nav[aria-label="Navegação estrutural"]'
    ) as HTMLElement;
    expect(nav).toBeTruthy();
    expect(nav.querySelector('a')?.getAttribute('href')).toBe('/');
    expect(nav.querySelectorAll('a').length).toBe(1);
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe(
      'Filmes em cartaz'
    );
  });

  it('changes theme preference', () => {
    const select = fixture.nativeElement.querySelector(
      '#theme-select'
    ) as HTMLSelectElement;
    select.value = 'dark';
    select.dispatchEvent(new Event('change'));
    expect(theme.setPreference).toHaveBeenCalledWith('dark');
  });

  it('shows the install invitation and handles install/dismiss', async () => {
    install.showPrompt.set(true);
    fixture.detectChanges();
    const installButton = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ).find((button) => (button as HTMLButtonElement).textContent?.includes('Instalar')) as
      | HTMLButtonElement
      | undefined;
    expect(installButton).toBeTruthy();
    await (fixture.componentInstance as any).installApp();
    expect(install.promptInstall).toHaveBeenCalled();
    expect(toast.toasts().some((item) => item.message.includes('instalado'))).toBeTrue();

    const dismiss = fixture.nativeElement.querySelector(
      'button[aria-label="Dispensar convite de instalação"]'
    ) as HTMLButtonElement;
    dismiss.click();
    expect(install.dismiss).toHaveBeenCalled();
  });

  it('goes back through history when there is a previous entry', () => {
    spyOnProperty(window.history, 'length', 'get').and.returnValue(2);
    (fixture.componentInstance as any).goBack();
    expect(locationBack).toHaveBeenCalled();
  });
});
