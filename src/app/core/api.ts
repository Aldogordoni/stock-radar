import { Service } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Alert, Detail, Front, Holding, MarketEvent, Member, NewsItem, Notice, Overview, PushSettings, SavedStory, Watch } from './models';

/** Both values are public by design: row security decides who reads what */
const URL_BASE = 'https://ysawyyyhfgtuvqkpyhpl.supabase.co';
const PUBLIC_KEY = 'sb_publishable_2WfO9-7yO9h1RdD8aFNyPg_LFxdnBg1';
const SESSION = 'stock-radar-session';

export type HoldingInput = Omit<Holding, 'id'>;

@Service()
export class Api {
  private client?: Promise<SupabaseClient>;

  /** The library loads only for people who sign in, so the front page stays small */
  private db(): Promise<SupabaseClient> {
    return (this.client ??= import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(URL_BASE, PUBLIC_KEY, { auth: { storageKey: SESSION, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }),
    ));
  }
  hasSession(): boolean {
    try { return !!localStorage.getItem(SESSION); } catch { return false; }
  }

  async member(): Promise<Member | null> {
    const db = await this.db();
    const { data } = await db.auth.getSession();
    if (!data.session) return null;
    return (await this.ok(db.from('members').select('user_id,email,role,isa_paid').eq('user_id', data.session.user.id).maybeSingle())) as Member | null;
  }
  async signIn(email: string, password: string): Promise<void> {
    const { error } = await (await this.db()).auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'That email and password don’t match.' : 'Sign-in didn’t work. Check your connection and try again.');
  }
  async signOut(): Promise<void> {
    await (await this.db()).auth.signOut({ scope: 'local' });
  }

  private async ok<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data;
  }
  async holdings(): Promise<Holding[]> {
    const rows = await this.ok((await this.db()).from('holdings').select('id,symbol,name,kind,market,quantity,cost_gbp,last_price_gbp,last_price_at,note'));
    return (rows ?? []).map((h) => ({ ...h, quantity: +h.quantity, cost_gbp: +h.cost_gbp, last_price_gbp: +h.last_price_gbp })) as Holding[];
  }
  async saveHoldings(list: HoldingInput[]): Promise<void> {
    await this.ok((await this.db()).from('holdings').upsert(list, { onConflict: 'user_id,symbol' }));
  }
  async updateHolding(id: string, part: Partial<HoldingInput>): Promise<void> {
    await this.ok((await this.db()).from('holdings').update(part).eq('id', id));
  }
  async removeHolding(id: string): Promise<void> {
    await this.ok((await this.db()).from('holdings').delete().eq('id', id));
  }
  async watchlist(): Promise<Watch[]> {
    return ((await this.ok((await this.db()).from('watchlist').select('symbol,name').order('created_at'))) ?? []) as Watch[];
  }
  async watch(w: Watch): Promise<void> {
    await this.ok((await this.db()).from('watchlist').upsert(w, { onConflict: 'user_id,symbol', ignoreDuplicates: true }));
  }
  async unwatch(symbol: string): Promise<void> {
    await this.ok((await this.db()).from('watchlist').delete().eq('symbol', symbol));
  }
  async alerts(): Promise<Alert[]> {
    return (((await this.ok((await this.db()).from('alerts').select('id,symbol,direction,price_gbp'))) ?? []) as Alert[]).map((a) => ({ ...a, price_gbp: +a.price_gbp }));
  }
  async addAlert(a: Omit<Alert, 'id'>): Promise<void> {
    await this.ok((await this.db()).from('alerts').insert(a));
  }
  async removeAlert(id: string): Promise<void> {
    await this.ok((await this.db()).from('alerts').delete().eq('id', id));
  }
  async events(): Promise<MarketEvent[]> {
    return ((await this.ok((await this.db()).from('events').select('*').order('day'))) ?? []) as MarketEvent[];
  }
  /** Open to everybody, so it needs neither the library nor a session */
  async front(): Promise<Front> {
    const r = await fetch(`${URL_BASE}/functions/v1/news`);
    if (!r.ok) throw new Error('The news couldn’t be loaded.');
    return r.json();
  }
  /** Newest first. Opinion pieces come apart, or they would crowd out the news */
  async news(o: { since?: string; before?: string } = {}): Promise<NewsItem[]> {
    const db = await this.db();
    const part = (opinion: boolean, limit: number) => {
      let q = db.from('news').select('id,title,url,source,published_at,symbols,names,topics,kind,tone,general,added_at,summary');
      q = opinion ? q.eq('kind', 'Opinion') : q.neq('kind', 'Opinion');
      if (o.since) q = q.gt('added_at', o.since);
      if (o.before) q = q.lt('published_at', o.before);
      return this.ok(q.order('published_at', { ascending: false }).limit(limit));
    };
    const [news, opinion] = await Promise.all([part(false, 1000), part(true, 300)]);
    return [...(news ?? []), ...(opinion ?? [])] as NewsItem[];
  }
  /** Reads the news sources now, for this person's shares */
  collectNews(): Promise<{ added: number }> {
    return this.call('news', {});
  }
  async saved(): Promise<SavedStory[]> {
    return ((await this.ok((await this.db()).from('saved_news').select('news_id,title,url,source,published_at').order('saved_at', { ascending: false }).limit(300))) ?? []) as SavedStory[];
  }
  async saveStory(s: SavedStory): Promise<void> {
    await this.ok((await this.db()).from('saved_news').upsert(s, { onConflict: 'user_id,news_id', ignoreDuplicates: true }));
  }
  async dropStory(id: string): Promise<void> {
    await this.ok((await this.db()).from('saved_news').delete().eq('news_id', id));
  }
  async pushKey(): Promise<string> {
    const r = await fetch(`${URL_BASE}/functions/v1/news?key`);
    if (!r.ok) throw new Error('Notifications are not available right now.');
    return (await r.json()).key;
  }
  addDevice(sub: PushSubscriptionJSON): Promise<unknown> { return this.call('news', { action: 'device', sub }); }
  forgetDevice(endpoint: string): Promise<unknown> { return this.call('news', { action: 'forget', endpoint }); }
  testPush(): Promise<{ sent: number }> { return this.call('news', { action: 'test' }); }
  async pushEndpoints(): Promise<string[]> {
    return ((await this.ok((await this.db()).from('push_devices').select('endpoint'))) ?? []).map((d) => d.endpoint as string);
  }
  async pushSettings(): Promise<PushSettings | null> {
    return (await this.ok((await this.db()).from('push_settings').select('level,quiet,digest,digest_at').maybeSingle())) as PushSettings | null;
  }
  async savePushSettings(s: PushSettings): Promise<void> {
    const { level, quiet, digest, digest_at } = s, db = await this.db(), user = (await db.auth.getSession()).data.session?.user.id;
    const changed = await this.ok(db.from('push_settings').update({ level, quiet, digest, digest_at }).eq('user_id', user ?? '').select('level'));
    if (!changed?.length) await this.ok(db.from('push_settings').insert({ level, quiet, digest, digest_at }));
  }
  async notices(): Promise<Notice[]> {
    return ((await this.ok((await this.db()).from('notices').select('id,at,kind,level,title,body,symbol,links').order('at', { ascending: false }).limit(100))) ?? []) as Notice[];
  }
  async setIsaPaid(user: string, amount: number): Promise<void> {
    await this.ok((await this.db()).from('members').update({ isa_paid: amount }).eq('user_id', user));
  }

  /** Server functions answer with a sentence that a person can act on */
  private async call<T>(name: string, body: unknown): Promise<T> {
    const { data, error } = await (await this.db()).functions.invoke(name, { body: body as Record<string, unknown> });
    if (error) {
      const said = await (error as { context?: Response }).context?.json?.().catch(() => null);
      throw new Error(said?.error ?? 'The server didn’t answer. Try again in a minute.');
    }
    return data as T;
  }
  overview(holdings: Pick<Holding, 'symbol' | 'market'>[]): Promise<Overview> {
    return this.call('market', { action: 'overview', holdings: holdings.map(({ symbol, market }) => ({ symbol, market })) });
  }
  detail(symbol: string): Promise<Detail> {
    return this.call('market', { action: 'detail', symbol });
  }
  async search(text: string): Promise<Watch[]> {
    return (await this.call<{ list: Watch[] }>('market', { action: 'search', text })).list;
  }
  join(email: string, code: string, password: string): Promise<unknown> {
    return this.call('accounts', { action: 'join', email, code, password });
  }
  people(): Promise<{ members: { user_id: string; email: string; role: string }[]; invites: { email: string; expires_at: string }[] }> {
    return this.call('accounts', { action: 'list' });
  }
  invite(email: string): Promise<{ email: string; code: string }> {
    return this.call('accounts', { action: 'invite', email });
  }
  cancelInvite(email: string): Promise<unknown> {
    return this.call('accounts', { action: 'cancel', email });
  }
}
