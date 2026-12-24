-- Headlines, sources and links. Written by the news function only
create table public.news (
  id text primary key,
  title text not null check (length(title) <= 240),
  url text not null check (url like 'https://%'),
  source text not null default '',
  published_at timestamptz not null,
  symbols text[] not null default '{}',
  names jsonb not null default '{}',
  topics text[] not null default '{}',
  kind text not null default 'News' check (kind in ('News','Results','Rumour','Opinion','Official')),
  tone text not null default 'Neutral' check (tone in ('Positive','Neutral','Negative')),
  general boolean not null default false,
  added_at timestamptz not null default now()
);
create index news_published_idx on public.news (published_at desc);
create index news_symbols_idx on public.news using gin (symbols);

-- Stories that a person keeps. A copy, because old news is cleared
create table public.saved_news (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  news_id text not null check (length(news_id) <= 64),
  title text not null check (length(title) <= 240),
  url text not null check (url like 'https://%' and length(url) <= 1000),
  source text not null default '' check (length(source) <= 80),
  published_at timestamptz not null,
  saved_at timestamptz not null default now(),
  primary key (user_id, news_id)
);

alter table public.news enable row level security;
alter table public.saved_news enable row level security;
revoke all on public.news, public.saved_news from anon, authenticated;
grant select on public.news to authenticated;
grant select, insert, delete on public.saved_news to authenticated;
grant all on public.news, public.saved_news to service_role;

-- General stories are for every member. A story on one share only shows to people who follow that share,
-- so nobody can work out from the feed what someone else holds
create policy "members read" on public.news for select to authenticated using (
  exists (select 1 from public.members m where m.user_id = (select auth.uid()))
  and (general or symbols && (select coalesce(array_agg(s.symbol), '{}') from (
    select h.symbol from public.holdings h where h.user_id = (select auth.uid())
    union select w.symbol from public.watchlist w where w.user_id = (select auth.uid())) s))
);
create policy "read own" on public.saved_news for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.saved_news for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "delete own" on public.saved_news for delete to authenticated using ((select auth.uid()) = user_id);

-- The timer proves who it is with a random code that only the server can read
insert into public.market_cache (key, data) values ('job', jsonb_build_object('code', encode(extensions.gen_random_bytes(32), 'hex'))) on conflict (key) do nothing;
