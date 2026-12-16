import { Session } from './session.interface';

export interface Room {
  name?: string | null;
  type?: string[] | null;
  sessions?: Session[] | null;
}
