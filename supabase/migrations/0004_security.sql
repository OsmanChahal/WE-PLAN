-- Privacy rules, permissions, functions and live updates.

-- ---------------------------------------------------------------------------
-- Helpers. The private schema is not reachable through the public API.
-- "security definer" lets them read memberships without triggering the
-- policies that call them, which would loop forever.
-- ---------------------------------------------------------------------------
create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create function private.is_room_member(target_room uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = target_room and m.user_id = (select auth.uid())
  );
$$;

create function private.shares_room_with(target_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.room_members mine
    join public.room_members theirs on theirs.room_id = mine.room_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = target_user
  );
$$;

-- 8 characters from 32, without the look-alikes I, O, 0 and 1.
-- Bytes 6 and 8 of a UUID are not fully random, so they are skipped.
create function private.generate_invite_code()
returns text language sql volatile set search_path = '' as $$
  with random as (select uuid_send(gen_random_uuid()) as bytes)
  select string_agg(
    substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(bytes, i) % 32 + 1, 1), ''
  )
  from random, unnest(array[0, 1, 2, 3, 4, 5, 9, 10]) as i;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger user_settings_touch before update on public.user_settings
  for each row execute function private.touch_updated_at();
create trigger rooms_touch before update on public.rooms
  for each row execute function private.touch_updated_at();
create trigger tasks_touch before update on public.tasks
  for each row execute function private.touch_updated_at();
create trigger fitness_profiles_touch before update on public.fitness_profiles
  for each row execute function private.touch_updated_at();
create trigger notification_preferences_touch
  before update on public.notification_preferences
  for each row execute function private.touch_updated_at();

create function private.check_timezone()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Only real zone names. Offsets such as "+03" would ignore clock changes.
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger user_settings_timezone
  before insert or update of timezone on public.user_settings
  for each row execute function private.check_timezone();
create trigger rooms_timezone before insert or update of timezone on public.rooms
  for each row execute function private.check_timezone();

-- Keeps status, progress and completed_at in agreement, whichever one changed.
create function private.sync_task_progress()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'todo' then
      new.progress := 0;
    elsif new.status = 'progress' and new.progress = 100 then
      new.progress := 50;
    end if;
  elsif new.status <> 'done' or tg_op = 'UPDATE' then
    new.status := case
      when new.progress = 100 then 'done'
      when new.progress > 0 then 'progress'
      when new.status = 'done' then 'todo'
      else new.status
    end;
  end if;

  if new.status = 'done' then
    new.progress := 100;
    if tg_op = 'UPDATE' and old.status = 'done' then
      new.completed_at := old.completed_at;
    else
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger tasks_sync_progress before insert or update on public.tasks
  for each row execute function private.sync_task_progress();

-- Friends are not told about changes to rows they may no longer read. Touching the
-- profile, which they can read, tells their screens to reload.
create function private.announce_hidden_task()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set tasks_hidden_at = now() where id = new.owner_id;
  return null;
end;
$$;

create trigger tasks_announce_hidden after update of is_private on public.tasks
  for each row when (new.is_private and not old.is_private)
  execute function private.announce_hidden_task();

-- Creates the profile the first time someone signs in. The name and picture come from
-- Google and are cleaned here, because an error would block the sign-in.
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  given_name text := left(btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''
  )), 40);
  picture text := new.raw_user_meta_data ->> 'avatar_url';
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    case when given_name = '' then 'Friend' else given_name end,
    case when picture ~ '^https://' and char_length(picture) <= 500 then picture end
  );
  insert into public.user_settings (user_id) values (new.id);
  insert into public.notification_preferences (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- When someone leaves: an empty room is deleted, and an owner's room passes to
-- whoever has been in it longest.
create function private.handle_member_left()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  next_owner uuid;
begin
  -- Locking the room makes simultaneous leaves and joins wait their turn.
  perform 1 from public.rooms where id = old.room_id for update;
  if not found then
    return null;
  end if;

  select user_id into next_owner from public.room_members
  where room_id = old.room_id order by joined_at, user_id limit 1;

  if next_owner is null then
    delete from public.rooms where id = old.room_id;
  else
    update public.rooms set owner_id = next_owner
    where id = old.room_id and owner_id = old.user_id;
  end if;
  return null;
end;
$$;

create trigger room_members_left after delete on public.room_members
  for each row execute function private.handle_member_left();

-- Without this, deleting an account would also delete the rooms friends still use.
create function private.leave_rooms_before_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.room_members where user_id = old.id;
  return old;
end;
$$;

create trigger profiles_leave_rooms before delete on public.profiles
  for each row execute function private.leave_rooms_before_delete();

-- ---------------------------------------------------------------------------
-- Functions the app can call
-- ---------------------------------------------------------------------------
create function public.create_room(
  room_name text,
  room_timezone text,
  daily_enabled boolean default true,
  daily_time time default '21:00',
  weekly_enabled boolean default true,
  weekly_day smallint default 0,
  weekly_time time default '20:00'
)
returns public.rooms language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_room public.rooms;
begin
  if me is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  insert into public.rooms (
    name, invite_code, owner_id, timezone,
    daily_enabled, daily_time, weekly_enabled, weekly_day, weekly_time
  )
  values (
    btrim(room_name), private.generate_invite_code(), me, room_timezone,
    create_room.daily_enabled, create_room.daily_time,
    create_room.weekly_enabled, create_room.weekly_day, create_room.weekly_time
  )
  returning * into new_room;
  insert into public.room_members (room_id, user_id) values (new_room.id, me);
  return new_room;
end;
$$;

create function public.join_room(code text)
returns public.rooms language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  found_room public.rooms;
begin
  if me is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  -- Accepts lower case, spaces and dashes, since people type codes by hand.
  select * into found_room from public.rooms
  where invite_code = upper(regexp_replace(code, '[\s-]', '', 'g'))
  for update;
  if not found then
    raise exception 'invalid_invite_code' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.room_members where room_id = found_room.id and user_id = me
  ) then
    return found_room;
  end if;
  if (select count(*) from public.room_members where room_id = found_room.id) >= 20 then
    raise exception 'room_full' using errcode = 'P0001';
  end if;
  insert into public.room_members (room_id, user_id) values (found_room.id, me);
  return found_room;
end;
$$;

-- Makes the old invite code useless, for example after it was shared by mistake.
create function public.reset_invite_code(target_room uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  new_code text;
begin
  update public.rooms set invite_code = private.generate_invite_code()
  where id = target_room and owner_id = (select auth.uid())
  returning invite_code into new_code;
  if new_code is null then
    raise exception 'not_room_owner' using errcode = '42501';
  end if;
  return new_code;
end;
$$;

-- No membership check, so only the notification sender may call it directly.
create function private.summarize_room(target_room uuid, from_date date, to_date date)
returns table (
  user_id uuid, display_name text, avatar_url text,
  done integer, total integer, percent integer,
  workouts_done integer, workouts_total integer
)
language sql stable security definer set search_path = '' as $$
  select
    p.id, p.display_name, p.avatar_url,
    (count(t.id) filter (where t.status = 'done'))::integer,
    count(t.id)::integer,
    coalesce(
      round(100.0 * count(t.id) filter (where t.status = 'done') / nullif(count(t.id), 0)),
      0
    )::integer,
    (count(t.id) filter (where t.kind = 'workout' and t.status = 'done'))::integer,
    (count(t.id) filter (where t.kind = 'workout'))::integer
  from public.room_members m
  join public.profiles p on p.id = m.user_id
  -- Private tasks are left out for everyone, so the numbers never hint at them.
  left join public.tasks t
    on t.owner_id = m.user_id
    and not t.is_private
    and t.due_date between from_date and to_date
  where m.room_id = target_room
  group by p.id, m.joined_at
  order by m.joined_at, p.id;
$$;

create function public.room_summary(target_room uuid, from_date date, to_date date)
returns table (
  user_id uuid, display_name text, avatar_url text,
  done integer, total integer, percent integer,
  workouts_done integer, workouts_total integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_room_member(target_room) then
    raise exception 'not_room_member' using errcode = '42501';
  end if;
  if from_date is null or to_date is null or to_date < from_date
    or to_date - from_date > 366 then
    raise exception 'invalid_date_range' using errcode = '22023';
  end if;
  return query select * from private.summarize_room(target_room, from_date, to_date);
end;
$$;

-- One phone belongs to whoever signed in on it last, so notifications never go to
-- the previous person.
create function public.save_push_subscription(endpoint text, p256dh text, auth_key text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth)
  values (
    me, save_push_subscription.endpoint, save_push_subscription.p256dh, auth_key
  )
  on conflict on constraint push_subscriptions_endpoint_key do update
  set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

-- Deletes the account and, through the foreign keys, everything that belongs to it.
create function public.delete_account()
returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Permissions. Supabase grants everything by default, so start from nothing.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant execute on function
  private.is_room_member(uuid), private.shares_room_with(uuid)
to authenticated;
grant execute on function private.summarize_room(uuid, date, date) to service_role;
grant execute on function
  public.create_room(text, text, boolean, time, boolean, smallint, time),
  public.join_room(text),
  public.reset_invite_code(uuid),
  public.room_summary(uuid, date, date),
  public.save_push_subscription(text, text, text),
  public.delete_account()
to authenticated;

grant select, update (display_name, avatar_url) on public.profiles to authenticated;
grant select, update (gender, language, timezone, onboarded_at)
  on public.user_settings to authenticated;
grant select, delete, update (
  name, timezone, daily_enabled, daily_time, weekly_enabled, weekly_day, weekly_time
) on public.rooms to authenticated;
grant select, delete on public.room_members to authenticated;
grant select, insert, update, delete on
  public.tasks, public.reactions, public.fitness_profiles,
  public.workout_plans, public.workout_sessions, public.workout_exercises
to authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant select, update (daily_summary, weekly_summary, reminders, reactions)
  on public.notification_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.tasks enable row level security;
alter table public.reactions enable row level security;
alter table public.fitness_profiles enable row level security;
alter table public.workout_plans enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_preferences enable row level security;
-- No policy: only the notification sender can use the log.
alter table public.notification_log enable row level security;

create policy "read own or room member profiles" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_room_with(id));
create policy "update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "read own settings" on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "update own settings" on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "read joined rooms" on public.rooms
  for select to authenticated using (private.is_room_member(id));
create policy "owner updates room" on public.rooms
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owner deletes room" on public.rooms
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "read members of joined rooms" on public.room_members
  for select to authenticated using (private.is_room_member(room_id));
create policy "leave room" on public.room_members
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "read own or shared tasks" on public.tasks
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (not is_private and private.shares_room_with(owner_id))
  );
create policy "create own tasks" on public.tasks
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "update own tasks" on public.tasks
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own tasks" on public.tasks
  for delete to authenticated using (owner_id = (select auth.uid()));

-- The subquery on tasks obeys the task rules above, so a reaction is visible, or
-- allowed, only when its task is.
create policy "read reactions on visible tasks" on public.reactions
  for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
create policy "react to friends' tasks" on public.reactions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.owner_id <> (select auth.uid())
    )
  );
create policy "change own reaction" on public.reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.owner_id <> (select auth.uid())
    )
  );
create policy "remove own reaction" on public.reactions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "own fitness profile" on public.fitness_profiles
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own workout plans" on public.workout_plans
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own workout sessions" on public.workout_sessions
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own workout exercises" on public.workout_exercises
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "read own push subscriptions" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "remove own push subscriptions" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "read own preferences" on public.notification_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "update own preferences" on public.notification_preferences
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Live updates. Subscribers still receive only the rows they are allowed to read.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.tasks, public.reactions, public.rooms, public.room_members, public.profiles;
