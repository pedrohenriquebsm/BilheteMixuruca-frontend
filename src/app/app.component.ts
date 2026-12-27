import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { RouterLink, RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AppHeaderComponent } from './shared/_components/app-header/app-header.component';
import { ConsentBannerComponent } from './shared/_components/consent-banner/consent-banner.component';
import { OfflineBannerComponent } from './shared/_components/offline-banner/offline-banner.component';
import { ToastContainerComponent } from './shared/ui/toast/toast-container.component';
import { AnalyticsService } from './shared/services/analytics.service';
import { AppUpdateService } from './shared/services/app-update.service';
import { NavigationA11yService } from './shared/services/navigation-a11y.service';

@Component({
  selector: 'app-root',
  imports: [
    RouterLink,
    RouterOutlet,
    AppHeaderComponent,
    OfflineBannerComponent,
    ToastContainerComponent,
    ConsentBannerComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  title = 'BilheteMixuruca';

  protected readonly a11y = inject(NavigationA11yService);
  protected readonly update = inject(AppUpdateService);

  private readonly router = inject(Router);
  private readonly analytics = inject(AnalyticsService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.a11y.start();
    this.update.start();

    const subscription = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.analytics.trackPageView(event.urlAfterRedirects);
      });
    this.destroyRef.onDestroy(() => subscription.unsubscribe());
  }

  protected applyUpdate(): void {
    void this.update.applyUpdate();
  }

  protected dismissUpdate(): void {
    this.update.dismiss();
  }
}
