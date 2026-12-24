-- Saves a generated workout plan in one step, so a lost connection can never leave
-- half a plan behind. It runs with the caller's own permissions.
create function public.create_workout_plan(plan jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_plan uuid;
  new_session uuid;
  new_task uuid;
  item jsonb;
begin
  if jsonb_array_length(plan -> 'sessions') not between 1 and 60 then
    raise exception 'invalid_plan' using errcode = '22023';
  end if;

  -- Replaces what is still ahead. Finished workouts and past days stay as history.
  delete from public.tasks t using public.workout_sessions s
  where s.task_id = t.id and s.user_id = me and t.owner_id = me
    and t.status <> 'done' and t.due_date >= (plan ->> 'starts_on')::date;
  delete from public.workout_sessions
  where user_id = me and completed_at is null and task_id is null
    and session_date >= (plan ->> 'starts_on')::date;
  update public.workout_plans set is_active = false where user_id = me and is_active;

  insert into public.workout_plans (user_id, goals, location, level, starts_on, ends_on)
  values (
    me,
    array(select jsonb_array_elements_text(plan -> 'goals')),
    plan ->> 'location', plan ->> 'level',
    (plan ->> 'starts_on')::date, (plan ->> 'ends_on')::date
  )
  returning id into new_plan;

  for item in select * from jsonb_array_elements(plan -> 'sessions') loop
    insert into public.tasks
      (owner_id, kind, title, emoji, color, due_date, due_time, remind_before)
    values (
      me, 'workout', item ->> 'title', '💪', 'green',
      (item ->> 'date')::date, (item ->> 'time')::time, 15
    )
    returning id into new_task;

    insert into public.workout_sessions
      (plan_id, user_id, task_id, session_date, focus, estimated_minutes)
    values (
      new_plan, me, new_task, (item ->> 'date')::date, item ->> 'focus',
      (item ->> 'minutes')::smallint
    )
    returning id into new_session;

    insert into public.workout_exercises
      (session_id, user_id, position, exercise_key, sets, reps, seconds, rest_seconds)
    select
      new_session, me, e.position - 1, e.value ->> 'key',
      (e.value ->> 'sets')::smallint, (e.value ->> 'reps')::smallint,
      (e.value ->> 'seconds')::smallint, (e.value ->> 'rest')::smallint
    from jsonb_array_elements(item -> 'exercises') with ordinality as e (value, position);
  end loop;
  return new_plan;
end;
$$;

create function public.complete_workout_session(target_session uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  linked_task uuid;
begin
  update public.workout_sessions set completed_at = coalesce(completed_at, now())
  where id = target_session and user_id = (select auth.uid())
  returning task_id into linked_task;
  if not found then
    raise exception 'session_not_found' using errcode = 'P0002';
  end if;
  update public.tasks set status = 'done' where id = linked_task;
end;
$$;

revoke all on function
  public.create_workout_plan(jsonb), public.complete_workout_session(uuid)
from public, anon, authenticated;
grant execute on function
  public.create_workout_plan(jsonb), public.complete_workout_session(uuid)
to authenticated;
