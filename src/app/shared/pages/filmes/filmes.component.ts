import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MoviePosterComponent } from '../../_components/movie-poster/movie-poster.component';
import { Event } from '../../interfaces/event.interface';
import { FilmeService } from '../../services/filme.service';
import { pickImageUrl, POSTER_PLACEHOLDER } from '../../utils/ingresso.utils';

interface MovieCard {
  id: string;
  title: string;
  urlKey: string;
  posterUrl: string;
}

@Component({
  selector: 'app-filmes',
  imports: [MoviePosterComponent],
  templateUrl: './filmes.component.html',
  styleUrl: './filmes.component.css',
})
export class FilmesComponent {
  idCity = '';
  filmes = signal<MovieCard[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  readonly skeletons = Array.from({ length: 10 });

  private readonly route = inject(ActivatedRoute);
  private readonly filmeService = inject(FilmeService);

  async ngOnInit() {
    this.idCity = this.route.snapshot.paramMap.get('idCity') ?? '';
    await this.load();
  }

  async load() {
    this.loading.set(true);
    this.error.set(null);

    try {
      const events = await firstValueFrom(this.filmeService.getCartaz(this.idCity || null));
      this.filmes.set(
        events
          .map((event) => this.toMovieCard(event))
          .filter((movie): movie is MovieCard => movie !== null)
      );
    } catch (error: unknown) {
      this.error.set(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os filmes em cartaz.'
      );
    } finally {
      this.loading.set(false);
    }
  }

  private toMovieCard(event: Event): MovieCard | null {
    if (!event.id) {
      return null;
    }

    return {
      id: event.id,
      title: event.title?.trim() || 'Filme sem título',
      urlKey: event.urlKey?.trim() || event.id,
      posterUrl: pickImageUrl(event.images) ?? POSTER_PLACEHOLDER,
    };
  }
}
