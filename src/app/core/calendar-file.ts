import { MarketEvent } from './models';

const clean = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = (line: string) => line.match(/.{1,60}/gu)?.join('\r\n ') ?? line;
const compact = (iso: string) => iso.replace(/-/g, '');
function after(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}
/** All-day entries that every calendar app can read */
export function toCalendarFile(events: MarketEvent[]): string {
  const now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const body = events.flatMap((e) => [
    'BEGIN:VEVENT', `UID:${e.id}@stock-radar`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${compact(e.day)}`, `DTEND;VALUE=DATE:${compact(after(e.day))}`,
    fold(`SUMMARY:${clean(e.title + (e.confirmed ? '' : ' (expected)'))}`), fold(`DESCRIPTION:${clean([e.time_text, e.detail].filter(Boolean).join('. '))}`),
    'TRANSP:TRANSPARENT', 'END:VEVENT',
  ]);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stock Radar//EN', ...body, 'END:VCALENDAR', ''].join('\r\n');
}
export function saveFile(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
