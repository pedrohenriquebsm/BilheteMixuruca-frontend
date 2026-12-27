import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MovieDetailsComponent, MovieDetailsData } from './movie-details.component';

const movie: MovieDetailsData = {
  title: 'Filme Exemplo',
  originalTitle: 'Example Movie',
  synopsis: 'Uma sinopse completa.',
  duration: '125',
  contentRating: '14',
  releaseYear: null,
  premiereYear: '2026',
  countryOrigin: 'Brasil',
  genres: ['Ação', ' ', 'Aventura'],
  cast: 'Ator Um, Atriz Dois',
  director: 'Diretora',
  siteURL: 'https://ingresso.example/filme',
  trailers: [
    { url: 'https://youtube.example/trailer' },
    { url: 'javascript:alert(1)' },
  ],
  comingSoon: true,
  preSale: true,
};

describe('MovieDetailsComponent', () => {
  let fixture: ComponentFixture<MovieDetailsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MovieDetailsComponent] });
    fixture = TestBed.createComponent(MovieDetailsComponent);
    fixture.componentRef.setInput('movie', movie);
    fixture.componentRef.setInput('showTitle', true);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('renders formatted metadata, synopsis, cast and safe links', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h3')?.textContent).toContain('Filme Exemplo');
    expect(root.textContent).toContain('Example Movie');
    expect(root.textContent).toContain('14 anos');
    expect(root.textContent).toContain('2h 5min');
    expect(root.textContent).toContain('2026');
    expect(root.textContent).toContain('Em breve');
    expect(root.textContent).toContain('Pré-venda');
    expect(root.textContent).toContain('Ação');
    expect(root.textContent).toContain('Aventura');
    expect(root.textContent).not.toContain('javascript:alert');
    expect(root.textContent).toContain('Uma sinopse completa.');
    expect(root.textContent).toContain('Brasil');
    expect(root.textContent).toContain('Diretora');
    expect(root.textContent).toContain('Ator Um, Atriz Dois');

    const links = Array.from(root.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://youtube.example/trailer',
      'https://ingresso.example/filme',
    ]);
    links.forEach((link) => {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    });
  });

  it('hides the title header by default and tolerates missing optional fields', () => {
    fixture.componentRef.setInput('showTitle', false);
    fixture.componentRef.setInput('movie', { title: 'Só título' });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h3')).toBeNull();
    expect(root.querySelectorAll('a').length).toBe(0);
    expect(root.textContent).not.toContain('Só título');
  });
});
