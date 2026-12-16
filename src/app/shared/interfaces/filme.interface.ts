import { Event } from './event.interface';

export interface Filme {
  id?: string | null;
  name?: string | null;
  carouselSlug?: string | null;
  priority?: number;
  type?: string | null;
  hasLink?: boolean;
  displayOnCatalog?: boolean;
  seeMorePageUrl?: string | null;
  events?: Event[] | null;
  items?: unknown[] | null;
}
