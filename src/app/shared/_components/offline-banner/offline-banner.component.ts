import { Component, DestroyRef, inject, signal } from '@angular/core';

@Component({
  selector: 'app-offline-banner',
  template: `
    @if (!online()) {
      <div
        class="border-b border-warning/40 bg-warning/10 text-base-content"
        role="status"
        aria-live="polite"
      >
        <div
          class="page-container flex items-center justify-center gap-2 py-2 text-center text-sm font-medium"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            class="h-4 w-4 shrink-0 text-warning"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M2 2l20 20" />
            <path d="M8.5 16.5a5 5 0 0 1 7 0" />
            <path d="M2 8.82a15 15 0 0 1 4.17-2.65" />
            <path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76" />
            <path d="M16.85 11.25a10 10 0 0 1 2.22 1.68" />
            <path d="M5 13a10 10 0 0 1 5.24-2.76" />
            <path d="M12 20h.01" />
          </svg>
          Você está offline. Mostrando dados salvos quando disponíveis.
        </div>
      </div>
    }
  `,
})
export class OfflineBannerComponent {
  protected readonly online = signal(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    if (typeof window === 'undefined') {
      return;
    }
    const update = () => this.online.set(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    destroyRef.onDestroy(() => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    });
  }
}
