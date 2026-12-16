import { Image } from './image.interface';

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
  city?: string | null;
  releaseYear?: number | null;
}
