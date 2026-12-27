import { Injectable, signal } from '@angular/core';

export interface Breadcrumb {
  label: string;
  link?: string | readonly unknown[];
}

@Injectable({ providedIn: 'root' })
export class BreadcrumbService {
  private readonly crumbsSig = signal<Breadcrumb[]>([]);
  readonly crumbs = this.crumbsSig.asReadonly();

  set(crumbs: Breadcrumb[]): void {
    this.crumbsSig.set(crumbs);
  }

  clear(): void {
    this.crumbsSig.set([]);
  }
}
