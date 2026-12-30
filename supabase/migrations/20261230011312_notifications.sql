-- Phones and browsers that asked for notifications. Written by the news function only
create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index push_devices_user_idx on public.push_devices (user_id);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;
grant select on public.push_devices to authenticated;
grant all on public.push_devices to service_role;
create policy "own devices" on public.push_devices for select to authenticated using (user_id = (select auth.uid()));

-- What each person wants to hear, in London time
create table public.push_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  level text not null default 'all' check (level in ('all','biggest','none')),
  quiet boolean not null default true,
  digest boolean not null default true,
  digest_at smallint not null default 450 check (digest_at between 0 and 1430 and digest_at % 30 = 0),
  digest_day date
);
alter table public.push_settings enable row level security;
revoke all on public.push_settings from anon, authenticated;
grant select on public.push_settings to authenticated;
grant insert (user_id, level, quiet, digest, digest_at), update (level, quiet, digest, digest_at) on public.push_settings to authenticated;
grant all on public.push_settings to service_role;
create policy "own settings read" on public.push_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "own settings add" on public.push_settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own settings change" on public.push_settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- What was sent, so that nothing goes out twice and everything can be read again
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('news','summary')),
  level smallint not null default 2,
  title text not null,
  body text not null default '',
  symbol text,
  stories text[] not null default '{}',
  links jsonb not null default '[]'
);
create index notices_user_idx on public.notices (user_id, at desc);
alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;
grant select on public.notices to authenticated;
grant all on public.notices to service_role;
create policy "own notices" on public.notices for select to authenticated using (user_id = (select auth.uid()));
