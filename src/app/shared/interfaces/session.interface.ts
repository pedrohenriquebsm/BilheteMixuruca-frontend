import { SessionDate } from './dateClass.interface';
import { TypeClass } from './typeclass.interface';

export interface Session {
  id: string;
  boxOfficeId?: string | null;
  eventBoxOfficeId?: string | null;
  price?: number | null;
  room?: string | null;
  type?: string[] | null;
  types?: TypeClass[] | null;
  date?: SessionDate | null;
  realDate?: SessionDate | null;
  time?: string | null;
  defaultSector?: string | null;
  midnightMessage?: string | null;
  siteURL?: string | null;
  nationalSiteURL?: string | null;
  appCheckoutUrl?: string | null;
  hasSeatSelection?: boolean;
  driveIn?: boolean;
  streaming?: boolean;
  isNewCheckout?: boolean;
  maxTicketsPerCar?: number;
  enabled?: boolean;
  blockMessage?: string | null;
}
