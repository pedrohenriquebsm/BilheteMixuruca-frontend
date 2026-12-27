import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class NavigationA11yService {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly announcementSig = signal('');
  readonly announcement = this.announcementSig.asReadonly();

  private started = false;
  private lastPath = '';

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        const path = event.urlAfterRedirects.split('?')[0].split('#')[0];
        const pathChanged = this.lastPath !== '' && path !== this.lastPath;
        const isInitial = this.lastPath === '';
        this.lastPath = path;

        if (isInitial) {
          return;
        }

        setTimeout(() => {
          const title = this.document.title;
          this.announcementSig.set(title);
          if (pathChanged) {
            const main = this.document.getElementById('conteudo-principal');
            main?.focus({ preventScroll: false });
          }
        }, 0);
      });
  }
}
