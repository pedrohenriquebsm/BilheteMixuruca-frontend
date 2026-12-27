import { Component, Input } from '@angular/core';
import {
  formatContentRating,
  formatDurationMinutes,
} from '../../utils/ingresso.utils';

export interface MovieDetailsData {
  title: string;
  originalTitle?: string | null;
  synopsis?: string | null;
  duration?: string | null;
  contentRating?: string | null;
  releaseYear?: number | null;
  premiereYear?: string | null;
  countryOrigin?: string | null;
  genres?: string[] | null;
  cast?: string | null;
  director?: string | null;
  siteURL?: string | null;
  trailers?: Array<{ url?: string | null }> | null;
  comingSoon?: boolean;
  preSale?: boolean;
}

@Component({
  selector: 'app-movie-details',
  templateUrl: './movie-details.component.html',
})
export class MovieDetailsComponent {
  @Input({ required: true }) movie!: MovieDetailsData;
  @Input() showTitle = false;

  protected get ratingLabel(): string | null {
    return formatContentRating(this.movie.contentRating);
  }

  protected get durationLabel(): string | null {
    return formatDurationMinutes(this.movie.duration);
  }

  protected get yearLabel(): string | null {
    const year = this.movie.releaseYear ?? this.movie.premiereYear;
    return year ? String(year) : null;
  }

  protected get trailerLinks(): Array<{ url: string; label: string }> {
    const links = (this.movie.trailers ?? [])
      .map((trailer) => trailer.url?.trim() ?? '')
      .filter((url) => /^https?:\/\//i.test(url));
    return links.slice(0, 3).map((url, index) => ({
      url,
      label: links.length > 1 ? `Trailer ${index + 1}` : 'Assistir trailer',
    }));
  }

  protected get genres(): string[] {
    return (this.movie.genres ?? []).filter((genre) => !!genre?.trim());
  }
}
