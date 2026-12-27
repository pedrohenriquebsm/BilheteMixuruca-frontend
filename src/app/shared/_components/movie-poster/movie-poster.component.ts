import { NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { POSTER_PLACEHOLDER } from '../../utils/ingresso.utils';

@Component({
  selector: 'app-movie-poster',
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './movie-poster.component.html',
  styleUrl: './movie-poster.component.css',
})
export class MoviePosterComponent {
  @Input() name: string = 'Título do filme';
  @Input() urlImage: string = POSTER_PLACEHOLDER;
  @Input() link: string | readonly unknown[] | null = null;
  @Input() meta: string = '';
  @Output() click = new EventEmitter<void>();

  onClick() {
    this.click.emit();
  }

  onImageError(event: Event) {
    const image = event.target as HTMLImageElement | null;
    if (image && image.src !== POSTER_PLACEHOLDER) {
      image.src = POSTER_PLACEHOLDER;
    }
  }
}
