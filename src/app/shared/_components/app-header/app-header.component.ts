import { Component, inject } from '@angular/core';
import { Location } from '@angular/common';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs/operators';
import { BreadcrumbService } from '../../services/breadcrumb.service';
import { InstallPromptService } from '../../services/install-prompt.service';
import { ThemePreference, ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';
import { WatchlistService } from '../../services/watchlist.service';

const isRootUrl = (url: string): boolean => url.split(/[?#]/)[0] === '/';

@Component({
  selector: 'app-header',
  imports: [RouterLink],
  templateUrl: './app-header.component.html',
})
export class AppHeaderComponent {
  protected readonly router = inject(Router);
  protected readonly breadcrumbs = inject(BreadcrumbService).crumbs;
  protected readonly theme = inject(ThemeService);
  protected readonly watchlist = inject(WatchlistService);
  protected readonly install = inject(InstallPromptService);
  private readonly location = inject(Location);
  private readonly toast = inject(ToastService);

  protected readonly isHome = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => isRootUrl(event.urlAfterRedirects)),
      startWith(isRootUrl(this.router.url))
    ),
    { initialValue: isRootUrl(this.router.url) }
  );

  protected goBack(): void {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      this.location.back();
    } else {
      void this.router.navigateByUrl('/');
    }
  }

  protected onThemeChange(event: Event): void {
    const value = ((event.target as HTMLSelectElement | null)?.value ??
      'system') as ThemePreference;
    this.theme.setPreference(value);
  }

  protected async installApp(): Promise<void> {
    const outcome = await this.install.promptInstall();
    if (outcome === 'accepted') {
      this.toast.success('Aplicativo instalado.');
    } else if (outcome === 'unavailable') {
      this.toast.info('Instalação indisponível neste navegador.');
    }
  }

  protected dismissInstall(): void {
    this.install.dismiss();
  }
}
