-- Decides which notifications are due. The "notify" Edge Function sends them.

-- One row of server-only settings. The keys are created by the function's setup step,
-- so nobody has to generate or copy them.
create table private.app_config (
  only_row boolean primary key default true check (only_row),
  notify_secret text not null
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  function_url text,
  vapid_public_key text,
  vapid_private_jwk jsonb
);
insert into private.app_config default values;

-- Moving a task to a new time allows its reminder to be sent again.
create function private.reset_reminder()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notification_log
  where user_id = new.owner_id and kind = 'reminder' and reference_id = new.id;
  return null;
end;
$$;
create trigger tasks_reset_reminder
  after update of due_date, due_time, remind_before on public.tasks
  for each row when (
    (old.due_date, old.due_time, old.remind_before)
      is distinct from (new.due_date, new.due_time, new.remind_before)
  )
  execute function private.reset_reminder();
create index tasks_reminders_idx on public.tasks (due_date)
  where remind_before is not null and status <> 'done';

-- Each summary's most recent scheduled moment, in the room's own time zone. Looking at
-- today and yesterday covers a summary set for just before midnight.
create function private.due_summaries(at_time timestamptz)
returns table (room_id uuid, kind text, for_date date)
language sql stable set search_path = '' as $$
  select r.id, s.kind, day::date
  from public.rooms r
  cross join lateral (values
    ('daily_summary', r.daily_enabled, r.daily_time, null::smallint),
    ('weekly_summary', r.weekly_enabled, r.weekly_time, r.weekly_day)
  ) as s (kind, enabled, send_time, weekday)
  cross join lateral (values
    ((at_time at time zone r.timezone)::date),
    ((at_time at time zone r.timezone)::date - 1)
  ) as d (day)
  cross join lateral (
    select (d.day + s.send_time) at time zone r.timezone as moment
  ) as m
  where s.enabled
    and (s.weekday is null or extract(dow from d.day) = s.weekday)
    -- Up to two hours late is still useful, for example after an outage.
    and m.moment <= at_time and m.moment > at_time - interval '2 hours'
    -- A room made after today's summary time waits for the next one.
    and m.moment > r.created_at;
$$;

-- Everything due and not sent yet, for people who want it and have a phone registered.
create function private.due_notifications(at_time timestamptz)
returns table (user_id uuid, kind text, reference_id uuid, for_date date, payload jsonb)
language sql stable set search_path = '' as $$
  with due as (
    select
      m.user_id, s.kind, s.room_id as reference_id, s.for_date,
      jsonb_build_object('room_id', r.id, 'room', r.name) as payload
    from private.due_summaries(at_time) s
    join public.rooms r on r.id = s.room_id
    join public.room_members m on m.room_id = r.id
    join public.notification_preferences p on p.user_id = m.user_id
    where case s.kind when 'daily_summary' then p.daily_summary else p.weekly_summary end

    union all

    select
      t.owner_id, 'reminder', t.id, t.due_date,
      jsonb_build_object(
        'title', t.title, 'emoji', t.emoji, 'time', to_char(t.due_time, 'HH24:MI'),
        'workout', t.kind = 'workout', 'date', t.due_date
      )
    from public.tasks t
    join public.user_settings u on u.user_id = t.owner_id
    join public.notification_preferences p on p.user_id = t.owner_id
    cross join lateral (
      select (t.due_date + t.due_time) at time zone u.timezone
        - make_interval(mins => t.remind_before) as moment
    ) as r
    where t.remind_before is not null and t.status <> 'done' and p.reminders
      and t.due_date between at_time::date - 1 and at_time::date + 3
      and r.moment <= at_time and r.moment > at_time - interval '30 minutes'

    union all

    select
      t.owner_id, 'reaction', md5(t.id::text || x.user_id::text)::uuid, x.created_at::date,
      jsonb_build_object(
        'name', f.display_name, 'emoji', x.emoji, 'title', t.title, 'date', t.due_date
      )
    from public.reactions x
    join public.tasks t on t.id = x.task_id
    join public.profiles f on f.id = x.user_id
    join public.notification_preferences p on p.user_id = t.owner_id
    where p.reactions
      and x.created_at <= at_time and x.created_at > at_time - interval '30 minutes'
  )
  select due.* from due
  where exists (
    select 1 from public.push_subscriptions s where s.user_id = due.user_id
  )
  and not exists (
    select 1 from public.notification_log l
    where l.user_id = due.user_id and l.kind = due.kind
      and l.reference_id = due.reference_id and l.for_date = due.for_date
  );
$$;

-- Marks everything due as sent and returns it. If two runs overlap, each notification
-- goes to only one of them.
create function public.claim_notifications(secret text, at_time timestamptz default now())
returns table (
  user_id uuid, kind text, for_date date, payload jsonb, language text,
  members jsonb, subscriptions jsonb
)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.app_config c where c.notify_secret = secret) then
    raise exception 'wrong_secret' using errcode = '42501';
  end if;
  return query
  with claimed as (
    insert into public.notification_log as l (user_id, kind, reference_id, for_date)
    select d.user_id, d.kind, d.reference_id, d.for_date
    from private.due_notifications(at_time) d
    on conflict do nothing
    returning l.user_id, l.kind, l.reference_id, l.for_date
  )
  select
    d.user_id, d.kind, d.for_date, d.payload, u.language,
    case when d.kind in ('daily_summary', 'weekly_summary') then (
      select jsonb_agg(jsonb_build_object(
        'me', s.user_id = d.user_id, 'name', s.display_name,
        'done', s.done, 'total', s.total, 'percent', s.percent,
        'workouts_done', s.workouts_done, 'workouts_total', s.workouts_total
      ))
      from private.summarize_room(
        d.reference_id,
        d.for_date - case d.kind when 'weekly_summary' then 6 else 0 end,
        d.for_date
      ) s
    ) end,
    (
      select jsonb_agg(jsonb_build_object(
        'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth
      ))
      from public.push_subscriptions s where s.user_id = d.user_id
    )
  from claimed
  join private.due_notifications(at_time) d using (user_id, kind, reference_id, for_date)
  join public.user_settings u on u.user_id = d.user_id;
end;
$$;

-- Phones that uninstalled the app are forgotten.
create function public.forget_push_endpoints(endpoints text[])
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = any (endpoints);
$$;

create function public.get_notify_config()
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) - 'only_row' from private.app_config c;
$$;

-- Keys are kept once made, because changing them would break every registered phone.
create function public.setup_notify(url text, public_key text, private_jwk jsonb)
returns void language sql security definer set search_path = '' as $$
  update private.app_config set
    function_url = url,
    vapid_private_jwk = case
      when vapid_public_key is null then private_jwk else vapid_private_jwk end,
    vapid_public_key = coalesce(vapid_public_key, public_key)
  -- Supabase refuses updates without a condition.
  where only_row;
$$;

-- The app needs the public half to register a phone.
create function public.get_push_public_key()
returns text language sql stable security definer set search_path = '' as $$
  select vapid_public_key from private.app_config;
$$;

revoke all on all tables in schema private from public, anon, authenticated;
revoke all on function
  private.reset_reminder(),
  private.due_summaries(timestamptz),
  private.due_notifications(timestamptz),
  public.claim_notifications(text, timestamptz),
  public.forget_push_endpoints(text[]),
  public.get_notify_config(),
  public.setup_notify(text, text, jsonb),
  public.get_push_public_key()
from public, anon, authenticated;
grant execute on function
  public.claim_notifications(text, timestamptz),
  public.forget_push_endpoints(text[]),
  public.get_notify_config(),
  public.setup_notify(text, text, jsonb)
to service_role;
grant execute on function public.get_push_public_key() to authenticated;
