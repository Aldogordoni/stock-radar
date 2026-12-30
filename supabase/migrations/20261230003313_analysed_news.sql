-- The feed's own short description, used to write the analysis and never shown as ours
alter table public.news add column summary text not null default '' check (length(summary) <= 400);
create index news_general_idx on public.news (published_at desc) where general and kind <> 'Opinion';

-- Written analysis of the news. About the world, never about one person's shares, so anybody can read it
create table public.analyses (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  body jsonb not null check (jsonb_typeof(body->'events') = 'array')
);
create index analyses_at_idx on public.analyses (at desc);
alter table public.analyses enable row level security;
revoke all on public.analyses from anon, authenticated;
grant select on public.analyses to anon, authenticated;
grant all on public.analyses to service_role;
create policy "everybody reads" on public.analyses for select to anon, authenticated using (true);

-- Every 10 minutes from now on
select cron.alter_job((select jobid from cron.job where jobname = 'collect-news'), schedule := '4-59/10 * * * *');
