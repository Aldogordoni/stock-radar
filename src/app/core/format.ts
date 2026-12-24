const LOCALE = 'en-GB';
const money0 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'GBP' });
const signed2 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'GBP', signDisplay: 'exceptZero' });
const percent0 = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 0 });
const percent1 = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 });
const signedPercent = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const names = new Intl.ListFormat(LOCALE);
const shares = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 4 });

/** A real minus sign, so that it never parts from its number at a line end */
const minus = (s: string) => s.replace('-', '\u2212\u2060');
export const gbp = (n: number) => minus((Math.abs(n) >= 1000 ? money0 : money2).format(n));
export const gbpWhole = (n: number) => minus(money0.format(n));
export const gbpExact = (n: number) => minus(money2.format(n));
export const gbpChange = (n: number) => minus(signed2.format(n));
export const pct = (n: number) => minus((Math.abs(n) < 0.1 ? percent1 : percent0).format(n));
export const pctChange = (n: number) => minus(signedPercent.format(n));
export const listText = (list: string[]) => names.format(list);
export const qty = (n: number) => shares.format(n);

/** A calendar day in the reader's own zone. 'YYYY-MM-DD' alone would be read as UTC */
export const dayOf = (iso: string) => new Date(iso + 'T12:00:00');
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daysUntil = (iso: string, now = new Date()) => Math.round((dayOf(iso).getTime() - dayOf(isoDay(now)).getTime()) / 86_400_000);

const long = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
const month = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
const stamp = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const dayText = (iso: string) => long.format(dayOf(iso));
const longest = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
export const longDay = (iso: string) => longest.format(dayOf(iso));
export const quarterText = (iso: string) => dayOf(iso).toLocaleDateString(LOCALE, { month: 'short', year: 'numeric' });
export const monthText = (iso: string) => month.format(dayOf(iso));
export const stampText = (t: number | string) => stamp.format(new Date(t));
export function inDays(iso: string): string {
  const n = daysUntil(iso);
  return n < 0 ? 'Passed' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 14 ? `In ${n} days` : n < 70 ? `In ${Math.round(n / 7)} weeks` : `In ${Math.round(n / 30.4)} months`;
}
export function ago(t: number | string): string {
  const time = typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t) ? dayOf(t).getTime() : new Date(t).getTime();
  const min = Math.max(0, Math.round((Date.now() - time) / 60_000));
  if (min < 60) return `${Math.max(1, min)} min ago`;
  if (min < 1440) return `${Math.round(min / 60)} hr ago`;
  const days = Math.round(min / 1440);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}
/** Links from outside are only ever https */
export const safeUrl = (url: string | undefined) => (url && /^https:\/\//.test(url) ? url : null);
