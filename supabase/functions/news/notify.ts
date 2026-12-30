// Sends what matters to the phones that asked for it. Runs after each collection, every 10 minutes.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { type Alarm, important, type Item, summary } from './important.ts';
import { allowed, type Device, type Keys, newKeys, send } from './push.ts';

const SITE = 'https://aldogordoni.github.io/stock-radar/', HOUR = 3_600_000;
/** In a day: alerts of the second level, and of any level. And at once, so that a busy hour stays readable */
const MOST = 8, MOST_ALL = 14, AT_ONCE = 3;
interface Settings { user_id: string; level: 'all' | 'biggest' | 'none'; quiet: boolean; digest: boolean; digest_at: number; digest_day: string | null }
interface Row extends Device { id: string; user_id: string; created_at: string }

const london = (now = Date.now()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minute: +p.hour * 60 + +p.minute };
};

/** This site's own key pair. Made here once, and never shown anywhere */
export async function keys(admin: SupabaseClient): Promise<Keys> {
  const read = async () => (await admin.from('market_cache').select('data').eq('key', 'push').maybeSingle()).data?.data as Keys | undefined;
  const old = await read();
  if (old?.pub) return old;
  await admin.from('market_cache').upsert({ key: 'push', data: await newKeys() }, { onConflict: 'key', ignoreDuplicates: true });
  return (await read())!;
}
const message = (a: Pick<Alarm, 'title' | 'body'>, tag: string) => ({
  notification: { title: a.title.slice(0, 160), body: a.body.slice(0, 900), icon: SITE + 'icons/icon-192.png', badge: SITE + 'icons/icon-192.png', tag, data: { onActionClick: { default: { operation: 'navigateLastFocusedOrOpen', url: 'alerts' } } } },
});
/** To every device of one person. Returns how many got it */
async function deliver(admin: SupabaseClient, devices: Row[], what: unknown, urgent: boolean): Promise<number> {
  const k = await keys(admin);
  const got = await Promise.all(devices.map(async (d) => {
    try {
      if (await send(d, what, k, SITE, urgent)) return 1;
      await admin.from('push_devices').delete().eq('id', d.id);
    } catch (e) { console.error('push', String(e).slice(0, 200)); }
    return 0;
  }));
  return got.reduce<number>((a, b) => a + b, 0);
}

export async function addDevice(admin: SupabaseClient, user: string, sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }): Promise<string | null> {
  const endpoint = String(sub?.endpoint ?? ''), p256dh = String(sub?.keys?.p256dh ?? ''), auth = String(sub?.keys?.auth ?? '');
  if (!allowed(endpoint) || !/^[\w-]{80,100}=*$/.test(p256dh) || !/^[\w-]{20,30}=*$/.test(auth)) return 'This browser’s push service isn’t supported.';
  const { data } = await admin.from('push_devices').select('id,endpoint').eq('user_id', user);
  if ((data ?? []).filter((d) => d.endpoint !== endpoint).length >= 10) return 'You have 10 devices already. Turn one off first.';
  const { error } = await admin.from('push_devices').upsert({ user_id: user, endpoint, p256dh, auth }, { onConflict: 'endpoint' });
  if (error) throw error;
  await admin.from('push_settings').upsert({ user_id: user }, { onConflict: 'user_id', ignoreDuplicates: true });
  return null;
}
export async function test(admin: SupabaseClient, user: string): Promise<number> {
  const { data } = await admin.from('push_devices').select('*').eq('user_id', user);
  return deliver(admin, (data ?? []) as Row[], message({ title: 'Notifications work', body: 'Important news on your shares and the markets will show up like this.' }, 'test'), true);
}

/** Dates of today: the general ones are a file of the site, the personal ones a table */
async function dueToday(admin: SupabaseClient, day: string, symbols: Map<string, string>): Promise<string[]> {
  const { data } = await admin.from('events').select('title,symbol,kind').eq('day', day);
  const own = (data ?? []) as { title: string; symbol: string | null; kind: string }[];
  let general: (typeof own[number] & { day: string })[] = [];
  try { const r = await fetch(SITE + 'data/events.json', { signal: AbortSignal.timeout(6_000) }); if (r.ok) general = await r.json(); } catch { /* then without them */ }
  return [...new Set([...own, ...general.filter((e) => e.day === day)].filter((e) => !e.symbol || symbols.has(e.symbol)).map((e) => e.title))].slice(0, 4);
}

export async function notify(admin: SupabaseClient, followed: (user: string) => Promise<{ symbols: string[]; names: Record<string, string> }>): Promise<number> {
  const { data: all } = await admin.from('push_devices').select('*');
  if (!all?.length) return 0;
  const people = new Map<string, Row[]>();
  for (const d of all as Row[]) people.set(d.user_id, [...(people.get(d.user_id) ?? []), d]);
  const ids = [...people.keys()], now = Date.now(), here = london(now);
  const [{ data: members }, { data: settings }, { data: news, error }, { data: written }, { data: past }] = await Promise.all([
    admin.from('members').select('user_id').in('user_id', ids),
    admin.from('push_settings').select('*').in('user_id', ids),
    admin.from('news').select('id,title,url,source,published_at,symbols,names,topics,kind,tone,general,summary').neq('kind', 'Opinion').gte('published_at', new Date(now - 26 * HOUR).toISOString()).order('published_at', { ascending: false }).limit(1000),
    admin.from('analyses').select('at,body').order('at', { ascending: false }).limit(1),
    admin.from('notices').select('user_id,at,kind,level,title,stories').in('user_id', ids).gte('at', new Date(now - 72 * HOUR).toISOString()),
  ]);
  if (error) throw error;
  let sent = 0;
  for (const { user_id } of members ?? []) {
    const set = { level: 'all', quiet: true, digest: true, digest_at: 450, digest_day: null, ...((settings ?? []).find((s) => s.user_id === user_id) ?? {}) } as Settings;
    const devices = people.get(user_id)!, mine = await followed(user_id), names = new Map(mine.symbols.map((s) => [s, mine.names[s] || s]));
    // Stories that only came in for somebody else's share stay out
    const items = ((news ?? []) as Item[]).filter((n) => n.general || n.symbols.some((s) => names.has(s)));
    const before = (past ?? []).filter((n) => n.user_id === user_id && n.kind === 'news'), today = before.filter((n) => now - Date.parse(n.at) < 24 * HOUR);

    const late = here.minute - set.digest_at;
    if (set.digest && set.digest_day !== here.day && late >= 0 && late < 180) {
      // Marked first: a summary that fails is better than one that comes every 10 minutes
      await admin.from('push_settings').update({ digest_day: here.day }).eq('user_id', user_id);
      const a = written?.[0], headline = a && now - Date.parse(a.at) < 14 * HOUR ? String(a.body?.brief || '') : '';
      const s = summary(items, names, headline, await dueToday(admin, here.day, names), now);
      await admin.from('notices').insert({ user_id, kind: 'summary', level: 2, title: s.title, body: s.body, stories: s.stories, links: s.links });
      sent += await deliver(admin, devices, message(s, 'summary-' + here.day), false);
    }
    if (set.level === 'none' || (set.quiet && (here.minute >= 23 * 60 || here.minute < 7 * 60))) continue;
    const since = Math.min(...devices.map((d) => Date.parse(d.created_at)));
    let second = today.filter((n) => n.level < 3).length, any = today.length, once = 0;
    for (const a of important(items, names, before as { title: string; stories: string[] }[], since, now)) {
      if (once >= AT_ONCE || any >= MOST_ALL) break;
      if (a.level < 3 && (set.level === 'biggest' || second >= MOST)) continue;
      const { data: row, error: bad } = await admin.from('notices').insert({ user_id, kind: 'news', level: a.level, title: a.title, body: a.body, symbol: a.symbol, stories: a.stories, links: a.links }).select('id').single();
      if (bad) { console.error('notice', bad.message); continue; }
      sent += await deliver(admin, devices, message(a, row.id), a.level === 3);
      once++; any++; if (a.level < 3) second++;
    }
  }
  await admin.from('notices').delete().lt('at', new Date(now - 30 * 24 * HOUR).toISOString());
  return sent;
}
