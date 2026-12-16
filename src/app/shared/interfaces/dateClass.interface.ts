export interface SessionDate {
  localDate?: string | null;
  isToday?: boolean;
  dayOfWeek?: string | null;
  dayAndMonth?: string | null;
  hour?: string | null;
  year?: string | null;
}

/** @deprecated Use `SessionDate`. */
export type DateClass = SessionDate;
