create schema if not exists private;
revoke all on schema private from anon, authenticated;

-- People with an account
create table public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'member' check (role in ('member','admin')),
  isa_paid numeric(12,2) not null default 0 check (isa_paid >= 0),
  created_at timestamptz not null default now()
);

-- Approved emails. Read and written by the accounts function only
create table public.invites (
  email text primary key check (email = lower(email)),
  code_hash text not null,
  role text not null default 'member' check (role in ('member','admin')),
  starter jsonb,
  attempts int not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.holdings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z0-9][A-Z0-9.\-]{0,11}$'),
  name text not null default '' check (length(name) <= 80),
  kind text not null default 'stock' check (kind in ('stock','fund')),
  market text not null default 'US' check (market in ('US','LSE','EU')),
  quantity numeric(20,8) not null check (quantity > 0),
  cost_gbp numeric(14,2) not null default 0 check (cost_gbp >= 0),
  last_price_gbp numeric(16,6) not null default 0 check (last_price_gbp >= 0),
  last_price_at timestamptz not null default now(),
  note text not null default '' check (length(note) <= 2000),
  created_at timestamptz not null default now(),
  unique (user_id, symbol)
);

create table public.watchlist (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z0-9][A-Z0-9.\-]{0,11}$'),
  name text not null default '' check (length(name) <= 80),
  created_at timestamptz not null default now(),
  primary key (user_id, symbol)
);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  symbol text not null,
  direction text not null check (direction in ('above','below')),
  price_gbp numeric(14,4) not null check (price_gbp > 0),
  created_at timestamptz not null default now()
);
create index alerts_user_idx on public.alerts (user_id);

-- Shared facts
create table public.events (
  id text primary key,
  day date not null,
  time_text text not null default '',
  title text not null,
  detail text not null default '',
  kind text not null check (kind in ('results','unlock','rates','data','market','tax')),
  symbol text,
  confirmed boolean not null default false,
  source_name text not null default '',
  source_url text not null default ''
);
create index events_day_idx on public.events (day);

create table public.scans (
  id text primary key,
  at timestamptz not null,
  headline text not null default '',
  news jsonb not null default '[]',
  radar jsonb not null default '[]'
);

create table public.market_cache (
  key text primary key,
  data jsonb not null,
  fetched_at timestamptz not null default now()
);

alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.holdings enable row level security;
alter table public.watchlist enable row level security;
alter table public.alerts enable row level security;
alter table public.events enable row level security;
alter table public.scans enable row level security;
alter table public.market_cache enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.members to authenticated;
grant update (isa_paid) on public.members to authenticated;
grant select, insert, update, delete on public.holdings, public.watchlist, public.alerts to authenticated;
grant select on public.events, public.scans to authenticated;
grant all on all tables in schema public to service_role;

create policy "own row" on public.members for select to authenticated using ((select auth.uid()) = user_id);
create policy "own allowance" on public.members for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "read own" on public.holdings for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.holdings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own" on public.holdings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own" on public.holdings for delete to authenticated using ((select auth.uid()) = user_id);

create policy "read own" on public.watchlist for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.watchlist for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "delete own" on public.watchlist for delete to authenticated using ((select auth.uid()) = user_id);

create policy "read own" on public.alerts for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.alerts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "delete own" on public.alerts for delete to authenticated using ((select auth.uid()) = user_id);

-- Facts are for members only
create policy "members read" on public.events for select to authenticated using (exists (select 1 from public.members m where m.user_id = (select auth.uid())));
create policy "members read" on public.scans for select to authenticated using (exists (select 1 from public.members m where m.user_id = (select auth.uid())));

-- Nobody signs up without an open invite, whatever the sign-up settings say
create function private.require_invite() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.invites i where i.email = lower(new.email) and i.used_at is null and i.expires_at > now()) then
    raise exception 'This email is not on the approved list';
  end if;
  return new;
end $$;
revoke all on function private.require_invite() from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.require_invite() to supabase_auth_admin;
create trigger require_invite before insert on auth.users for each row execute function private.require_invite();
