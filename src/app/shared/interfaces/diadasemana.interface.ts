import { Theater } from './theater.interface';

export interface DiaDaSemana {
  theaters?: Theater[] | null;
  date?: string | null;
  dateFormatted?: string | null;
  dayOfWeek?: string | null;
  isToday?: boolean;
  sessionTypes?: string[] | null;
}
