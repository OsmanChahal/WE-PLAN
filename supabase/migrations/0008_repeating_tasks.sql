-- Repeating tasks. A series is the rule. Every day it covers gets an ordinary task,
-- made ahead of time, so reminders, reactions, privacy and summaries work as usual.

create table public.task_series (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid()
    references public.profiles (id) on delete cascade,
  -- Copied to every new day. The limits are those of public.tasks.
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  emoji text check (char_length(emoji) <= 16),
  color text not null default 'blue'
    check (color in ('blue', 'red', 'yellow', 'green', 'pink')),
  due_time time,
  remind_before smallint check (remind_before between 0 and 1440),
  is_private boolean not null default false,
  -- 0 = Sunday. All seven means every day.
  weekdays smallint[] not null check (
    cardinality(weekdays) between 1 and 7
    and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  starts_on date not null,
  ends_on date,
  -- Days up to here exist already, so a day someone deleted is not made again.
  created_until date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (remind_before is null or due_time is not null),
  check (ends_on >= starts_on),
  unique (id, owner_id)
);
create index task_series_owner_id_idx on public.task_series (owner_id);
create trigger task_series_touch before update on public.task_series
  for each row execute function private.touch_updated_at();

alter table public.tasks
  add column series_id uuid,
  -- The day it was made for, which stays the same when the task is moved.
  add column series_date date,
  add constraint tasks_series_day_key unique (series_id, series_date),
  add constraint tasks_series_fkey foreign key (series_id, owner_id)
    references public.task_series (id, owner_id) on delete set null (series_id),
  add constraint tasks_series_date_check
    check (series_id is null or series_date is not null);

revoke all on public.task_series from public, anon, authenticated;
grant select, insert, update, delete on public.task_series to authenticated;
alter table public.task_series enable row level security;
create policy "own task series" on public.task_series
  for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Functions. They run with the caller's own permissions.
-- ---------------------------------------------------------------------------

-- Today on the owner's calendar.
create function private.today_for(person uuid)
returns date language sql stable set search_path = '' as $$
  select (now() at time zone s.timezone)::date
  from public.user_settings s where s.user_id = person;
$$;

-- Adds the days that are missing, never one before `first_day`.
create function private.extend_series(target_series uuid, first_day date)
returns void language plpgsql set search_path = '' as $$
declare
  series public.task_series;
  last_day date;
begin
  -- The lock keeps a nightly run and a change by the owner from mixing.
  select * into series from public.task_series where id = target_series for update;
  if not found then
    return;
  end if;
  last_day := greatest(first_day, series.starts_on) + 60;

  insert into public.tasks (
    owner_id, series_id, series_date, due_date, title, description, emoji, color,
    due_time, remind_before, is_private
  )
  select
    series.owner_id, series.id, d.day::date, d.day::date, series.title,
    series.description, series.emoji, series.color, series.due_time,
    series.remind_before, series.is_private
  from generate_series(
    greatest(first_day, series.starts_on, series.created_until + 1)::timestamp,
    least(last_day, series.ends_on)::timestamp,
    interval '1 day'
  ) as d (day)
  where extract(dow from d.day) = any (series.weekdays)
  on conflict on constraint tasks_series_day_key do nothing;

  update public.task_series set created_until = greatest(created_until, last_day)
  where id = series.id;
end;
$$;

-- Removes the unfinished days ahead, except the task that is open on the screen.
create function private.clear_series_ahead(target_series uuid, after_day date, keep uuid)
returns void language sql set search_path = '' as $$
  delete from public.tasks t
  where t.series_id = target_series and t.id is distinct from keep
    and t.status <> 'done' and t.series_date > after_day
    and t.due_date >= private.today_for(t.owner_id)
    and t.series_date >= private.today_for(t.owner_id);
$$;

-- Makes a repeating task, or changes one from the given day on. The task that was open
-- always stays, and it alone gets the new date, status or progress.
create function public.save_task_series(rule jsonb, from_task uuid default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := private.today_for(auth.uid());
  opened public.tasks;
  saved public.task_series;
  after_day date;
begin
  if from_task is not null then
    select * into opened from public.tasks where id = from_task and owner_id = me;
    if not found or opened.kind <> 'task' then
      raise exception 'task_not_found' using errcode = 'P0002';
    end if;
  end if;

  if opened.series_id is null then
    insert into public.task_series (
      owner_id, title, description, emoji, color, due_time, remind_before, is_private,
      weekdays, starts_on, ends_on, created_until
    )
    values (
      me, rule ->> 'title', coalesce(rule ->> 'description', ''), rule ->> 'emoji',
      rule ->> 'color', (rule ->> 'due_time')::time, (rule ->> 'remind_before')::smallint,
      (rule ->> 'is_private')::boolean,
      array(select jsonb_array_elements_text(rule -> 'weekdays')::smallint),
      (rule ->> 'due_date')::date, (rule ->> 'ends_on')::date,
      (rule ->> 'due_date')::date - 1
    )
    returning * into saved;
    after_day := saved.starts_on;
  else
    after_day := opened.series_date;
    perform 1 from public.task_series where id = opened.series_id for update;
    perform private.clear_series_ahead(opened.series_id, after_day, opened.id);
    update public.task_series set
      title = rule ->> 'title', description = coalesce(rule ->> 'description', ''),
      emoji = rule ->> 'emoji', color = rule ->> 'color',
      due_time = (rule ->> 'due_time')::time,
      remind_before = (rule ->> 'remind_before')::smallint,
      is_private = (rule ->> 'is_private')::boolean,
      weekdays = array(select jsonb_array_elements_text(rule -> 'weekdays')::smallint),
      ends_on = (rule ->> 'ends_on')::date,
      created_until = after_day
    where id = opened.series_id
    returning * into saved;
  end if;

  if from_task is not null then
    update public.tasks set
      series_id = saved.id, series_date = coalesce(opened.series_date, saved.starts_on),
      title = saved.title, description = saved.description, emoji = saved.emoji,
      color = saved.color, due_date = (rule ->> 'due_date')::date,
      due_time = saved.due_time, remind_before = saved.remind_before,
      is_private = saved.is_private,
      status = coalesce(rule ->> 'status', status),
      progress = coalesce((rule ->> 'progress')::smallint, progress)
    where id = from_task;
  end if;

  perform private.extend_series(saved.id, today);
  return saved.id;
end;
$$;

-- Stops a repeat. The open task stays as an ordinary one, or is deleted as well.
create function public.end_task_series(from_task uuid, keep_this boolean)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  opened public.tasks;
  last_day date;
begin
  select * into opened from public.tasks
  where id = from_task and owner_id = (select auth.uid()) and series_id is not null;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  perform 1 from public.task_series where id = opened.series_id for update;
  perform private.clear_series_ahead(opened.series_id, opened.series_date, opened.id);
  if keep_this then
    update public.tasks set series_id = null where id = opened.id;
  else
    delete from public.tasks where id = opened.id;
  end if;

  last_day := greatest(opened.series_date, private.today_for(opened.owner_id)) - 1;
  delete from public.task_series where id = opened.series_id and starts_on > last_day;
  update public.task_series set ends_on = last_day where id = opened.series_id;
end;
$$;

-- For the nightly job in the next migration.
create function private.extend_all_series()
returns void language plpgsql set search_path = '' as $$
declare
  series record;
begin
  for series in
    select s.id, private.today_for(s.owner_id) as today from public.task_series s
    where s.ends_on is null or s.ends_on > s.created_until
  loop
    perform private.extend_series(series.id, series.today);
  end loop;
end;
$$;

revoke all on function
  private.today_for(uuid),
  private.extend_series(uuid, date),
  private.clear_series_ahead(uuid, date, uuid),
  private.extend_all_series(),
  public.save_task_series(jsonb, uuid),
  public.end_task_series(uuid, boolean)
from public, anon, authenticated;
grant execute on function
  private.today_for(uuid),
  private.extend_series(uuid, date),
  private.clear_series_ahead(uuid, date, uuid),
  public.save_task_series(jsonb, uuid),
  public.end_task_series(uuid, boolean)
to authenticated;
