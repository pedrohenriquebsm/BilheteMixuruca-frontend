import { RouterLink } from '@angular/router';
import { Component, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { ConsentService } from '../../services/consent.service';

@Component({
  selector: 'app-consent-banner',
  imports: [RouterLink],
  templateUrl: './consent-banner.component.html',
})
export class ConsentBannerComponent {
  protected readonly consent = inject(ConsentService);
  protected readonly hasAnalytics = !!environment.ANALYTICS_DOMAIN.trim();

  protected accept(): void {
    this.consent.setStatus('granted');
  }

  protected deny(): void {
    this.consent.setStatus('denied');
  }
}
