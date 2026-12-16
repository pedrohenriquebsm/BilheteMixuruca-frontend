import { Room } from './room.interface';

export interface Theater {
  id?: string | null;
  boxOfficeId?: string | null;
  name?: string | null;
  urlKey?: string | null;
  siteURL?: string | null;
  address?: string | null;
  addressComplement?: string | null;
  number?: string | null;
  neighborhood?: string | null;
  cityName?: string | null;
  uf?: string | null;
  enabled?: boolean;
  blockMessage?: string | null;
  rooms?: Room[] | null;
}
