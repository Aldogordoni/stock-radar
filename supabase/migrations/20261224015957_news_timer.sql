-- Every 15 minutes, a few minutes off the hour so that it doesn't hit the feeds with everybody else
select cron.schedule('collect-news', '4,19,34,49 * * * *', $$
  select net.http_post(
    url := 'https://ysawyyyhfgtuvqkpyhpl.supabase.co/functions/v1/news',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-job', (select data->>'code' from public.market_cache where key = 'job')),
    timeout_milliseconds := 60000)
$$);
select cron.schedule('clear-timer-log', '37 3 * * *', $$ delete from cron.job_run_details where end_time < now() - interval '3 days' $$);
