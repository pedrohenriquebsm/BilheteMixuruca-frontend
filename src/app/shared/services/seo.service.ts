import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

export interface PageSeo {
  /** Título sem o sufixo da marca. */
  title: string;
  description?: string | null;
  /** Caminho relativo (ex.: `/filmes/1`) ou URL absoluta. */
  url?: string | null;
  image?: string | null;
  type?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | null;
}

const SITE_NAME = 'Bilhete Mixuruca';
const JSON_LD_ID = 'app-jsonld';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  setPage(page: PageSeo): void {
    const fullTitle = page.title.includes(SITE_NAME)
      ? page.title
      : `${page.title} | ${SITE_NAME}`;
    this.title.setTitle(fullTitle);

    const description =
      page.description?.trim() ||
      'Encontre sessões de cinema baratas, sem taxa de serviço, com horários e preços de bilheteria.';
    this.meta.updateTag({ name: 'description', content: description });

    const absoluteUrl = this.resolveUrl(page.url);
    this.setCanonical(absoluteUrl);

    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:title', content: fullTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:type', content: page.type ?? 'website' });
    if (absoluteUrl) {
      this.meta.updateTag({ property: 'og:url', content: absoluteUrl });
    }
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: fullTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });

    if (page.image) {
      const imageUrl = this.resolveUrl(page.image) ?? page.image;
      this.meta.updateTag({ property: 'og:image', content: imageUrl });
      this.meta.updateTag({ name: 'twitter:image', content: imageUrl });
    } else {
      this.meta.removeTag('property="og:image"');
      this.meta.removeTag('name="twitter:image"');
    }

    if (page.noindex) {
      this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    } else {
      this.meta.updateTag({ name: 'robots', content: 'index, follow' });
    }

    this.setJsonLd(page.jsonLd ?? null);
  }

  private resolveUrl(value?: string | null): string | null {
    if (!value) {
      return null;
    }
    if (/^https?:\/\//i.test(value)) {
      return value;
    }
    const base =
      typeof window !== 'undefined' && window.location
        ? window.location.origin
        : 'https://bilhetemixuruca.pages.dev';
    return `${base}${value.startsWith('/') ? value : `/${value}`}`;
  }

  private setCanonical(url: string | null): void {
    if (!url) {
      return;
    }
    const head = this.document.head;
    if (!head) {
      return;
    }
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', url);
  }

  private setJsonLd(data: Record<string, unknown> | null): void {
    const head = this.document.head;
    if (!head) {
      return;
    }
    const existing = this.document.getElementById(JSON_LD_ID);
    if (!data) {
      existing?.remove();
      return;
    }
    const script = (existing as HTMLScriptElement | null) ?? this.document.createElement('script');
    script.id = JSON_LD_ID;
    script.setAttribute('type', 'application/ld+json');
    script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
    if (!existing) {
      head.appendChild(script);
    }
  }
}
