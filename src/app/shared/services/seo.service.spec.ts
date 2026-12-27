import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';

import { SeoService } from './seo.service';

describe('SeoService', () => {
  let service: SeoService;
  let meta: Meta;
  let title: Title;
  let document: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SeoService);
    meta = TestBed.inject(Meta);
    title = TestBed.inject(Title);
    document = TestBed.inject(DOCUMENT);
    document.head
      .querySelectorAll('link[rel="canonical"], #app-jsonld')
      .forEach((element) => element.remove());
  });

  afterEach(() => {
    document.head
      .querySelectorAll('link[rel="canonical"], #app-jsonld')
      .forEach((element) => element.remove());
  });

  it('sets title, description, canonical, Open Graph and Twitter tags', () => {
    service.setPage({
      title: 'Filmes em cartaz em São Paulo (SP)',
      description: 'Descrição personalizada',
      url: '/filmes/1',
      image: '/icons/icon-512x512.png',
      type: 'video.movie',
    });

    expect(title.getTitle()).toBe(
      'Filmes em cartaz em São Paulo (SP) | Bilhete Mixuruca'
    );
    expect(meta.getTag('name="description"')?.content).toBe(
      'Descrição personalizada'
    );
    expect(meta.getTag('property="og:title"')?.content).toContain(
      'Filmes em cartaz em São Paulo (SP)'
    );
    expect(meta.getTag('property="og:description"')?.content).toBe(
      'Descrição personalizada'
    );
    expect(meta.getTag('property="og:type"')?.content).toBe('video.movie');
    expect(meta.getTag('property="og:image"')?.content).toBe(
      `${window.location.origin}/icons/icon-512x512.png`
    );
    expect(meta.getTag('name="twitter:card"')?.content).toBe(
      'summary_large_image'
    );
    expect(meta.getTag('name="twitter:image"')?.content).toBe(
      `${window.location.origin}/icons/icon-512x512.png`
    );
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');

    const canonical = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    );
    expect(canonical?.getAttribute('href')).toBe(
      `${window.location.origin}/filmes/1`
    );
    expect(service).toBeTruthy();
  });

  it('does not duplicate the brand suffix or meta tags on repeated updates', () => {
    service.setPage({ title: 'Bilhete Mixuruca — início', url: '/' });
    service.setPage({ title: 'Meus favoritos', url: '/favoritos' });

    expect(title.getTitle()).toBe('Meus favoritos | Bilhete Mixuruca');
    expect(
      document.head.querySelectorAll('meta[name="description"]').length
    ).toBe(1);
    expect(
      document.head.querySelectorAll('meta[property="og:title"]').length
    ).toBe(1);
    expect(
      document.head.querySelectorAll('link[rel="canonical"]').length
    ).toBe(1);
  });

  it('supports absolute URLs, images, noindex and removes stale image tags', () => {
    service.setPage({
      title: 'Sessões',
      url: 'https://example.test/filmes/1/sessoes/2/filme',
      image: 'https://cdn.example.test/poster.jpg',
      noindex: true,
    });

    expect(meta.getTag('property="og:url"')?.content).toBe(
      'https://example.test/filmes/1/sessoes/2/filme'
    );
    expect(meta.getTag('property="og:image"')?.content).toBe(
      'https://cdn.example.test/poster.jpg'
    );
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');

    service.setPage({ title: 'Sem imagem', url: '/sem-imagem' });
    expect(meta.getTag('property="og:image"')).toBeNull();
    expect(meta.getTag('name="twitter:image"')).toBeNull();
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
  });

  it('injects, updates and removes escaped JSON-LD', () => {
    service.setPage({
      title: 'Filme',
      url: '/filmes/1',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Movie',
        name: 'Filme </script><script>alert(1)</script>',
      },
    });

    const scripts = document.head.querySelectorAll(
      'script#app-jsonld[type="application/ld+json"]'
    );
    expect(scripts.length).toBe(1);
    const content = scripts[0].textContent ?? '';
    expect(content).not.toContain('</script>');
    expect(content).toContain('\\u003c/script>');
    const parsed = JSON.parse(content) as { name: string };
    expect(parsed.name).toContain('</script>');

    service.setPage({
      title: 'Outro',
      url: '/filmes/2',
      jsonLd: { '@type': 'Movie', name: 'Outro' },
    });
    expect(document.head.querySelectorAll('#app-jsonld').length).toBe(1);

    service.setPage({ title: 'Sem JSON-LD', url: '/sem-json' });
    expect(document.head.querySelector('#app-jsonld')).toBeNull();
  });
});
