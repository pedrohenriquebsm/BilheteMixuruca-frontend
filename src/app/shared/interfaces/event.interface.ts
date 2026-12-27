import { Image } from './image.interface';

export interface EventTrailer {
  type?: string | null;
  url?: string | null;
  embeddedUrl?: string | null;
}

export interface EventPremiereDate {
  localDate?: string | null;
  dayAndMonth?: string | null;
  year?: string | null;
}

export interface Event {
  id?: string | null;
  title?: string | null;
  originalTitle?: string | null;
  type?: string | null;
  countryOrigin?: string | null;
  priority?: number;
  contentRating?: string | null;
  duration?: string | null;
  synopsis?: string | null;
  urlKey?: string | null;
  siteURL?: string | null;
  images?: Image[] | null;
  isPlaying?: boolean;
  isComingSoon?: boolean;
  inPreSale?: boolean;
  isReexhibition?: boolean;
  city?: string | null;
  releaseYear?: number | null;
  rating?: number | null;
  cast?: string | null;
  director?: string | null;
  genres?: string[] | null;
  trailers?: EventTrailer[] | null;
  premiereDate?: EventPremiereDate | null;
  ratingDescriptors?: string[] | null;
}
