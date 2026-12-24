/**
 * Days are handled as plain "2027-01-31" text, the way the database stores them. That
 * avoids the classic bug where a time zone moves a task to the previous day.
 */
export type IsoDate = string;

const dayMs = 86_400_000;

function toUtc(date: IsoDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fromUtc(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

export function isIsoDate(value: string | undefined): value is IsoDate {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toUtc(value);
  return !Number.isNaN(date.getTime()) && fromUtc(date) === value;
}

/** The date on this phone's calendar. */
export function localDate(now = new Date()): IsoDate {
  return fromUtc(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

/** The time on this phone's clock, as "HH:MM". */
export function localTime(now = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(new Date(toUtc(date).getTime() + days * dayMs));
}

/** 0 = Sunday, the same numbering as the database. */
export function weekday(date: IsoDate): number {
  return toUtc(date).getUTCDay();
}

export function weekOf(date: IsoDate, firstDay: number): IsoDate[] {
  const start = addDays(date, -((weekday(date) - firstDay + 7) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function monthOf(date: IsoDate): { from: IsoDate; to: IsoDate } {
  const [year = 0, month = 1] = date.split('-').map(Number);
  return {
    from: fromUtc(new Date(Date.UTC(year, month - 1, 1))),
    to: fromUtc(new Date(Date.UTC(year, month, 0))),
  };
}

/** The current time zone name, such as "Asia/Riyadh". */
export function localTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export type Language = 'en' | 'ar';

/** Weeks start on Sunday in Arabic and Monday in English. */
export const firstWeekday: Record<Language, number> = { en: 1, ar: 0 };

/** Western digits and the Gregorian calendar in both languages. */
const locales: Record<Language, string> = { en: 'en-GB', ar: 'ar-u-ca-gregory-nu-latn' };

export function formatDate(
  date: IsoDate,
  language: Language,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  },
): string {
  return new Intl.DateTimeFormat(locales[language], {
    ...options,
    timeZone: 'UTC',
  }).format(toUtc(date));
}

export function formatWeekday(
  day: number,
  language: Language,
  style: 'short' | 'long' = 'short',
): string {
  // 3 January 2027 is a Sunday.
  return formatDate(addDays('2027-01-03', day), language, { weekday: style });
}

/** Accepts "18:00" or the database's "18:00:00". */
export function formatTime(time: string, language: Language): string {
  return new Intl.DateTimeFormat(language === 'ar' ? locales.ar : 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  }).format(new Date(`2027-01-01T${time.slice(0, 5)}:00Z`));
}
