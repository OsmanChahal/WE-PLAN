-- Checks every minute. The Edge Function is called only when something is due, which
-- keeps usage far below the free limit.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create function private.wake_notifier()
returns void language plpgsql security definer set search_path = '' as $$
declare
  config private.app_config;
begin
  select * into config from private.app_config;
  if config.function_url is null
    or not exists (select 1 from private.due_notifications(now())) then
    return;
  end if;
  perform net.http_post(
    url := config.function_url,
    headers := jsonb_build_object(
      'content-type', 'application/json', 'x-notify-secret', config.notify_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
end;
$$;
revoke all on function private.wake_notifier() from public, anon, authenticated;

select cron.schedule('notify', '* * * * *', 'select private.wake_notifier()');

-- Old records are of no use once their day has passed.
select cron.schedule(
  'clean-notification-log', '17 3 * * *',
  $$delete from public.notification_log where created_at < now() - interval '60 days'$$
);
select cron.schedule(
  'clean-cron-history', '27 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$
);
