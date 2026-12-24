-- The feed refreshes by itself: pg_cron keeps the time, pg_net calls the news function
create extension if not exists pg_cron;
create extension if not exists pg_net;
