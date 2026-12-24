-- Workout planner. Everything here is visible only to its owner. Friends see just
-- the linked task and whether it is done.

create table public.fitness_profiles (
  user_id uuid primary key default auth.uid()
    references public.profiles (id) on delete cascade,
  goals text[] not null check (
    cardinality(goals) > 0
    and goals <@ array['abs', 'fitness', 'strength', 'fat_loss', 'flexibility']
  ),
  location text not null check (location in ('home', 'gym')),
  equipment text[] not null default '{}' check (
    equipment <@ array['mat', 'dumbbells', 'bands', 'pull_up_bar', 'bench']
  ),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  -- 0 = Sunday, the same numbering as rooms.weekly_day.
  training_days smallint[] not null check (
    cardinality(training_days) between 1 and 7
    and training_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  session_minutes smallint not null check (session_minutes between 10 and 120),
  preferred_time time not null,
  injuries text[] not null default '{}' check (
    injuries <@ array['back', 'knee', 'shoulder', 'wrist', 'neck', 'ankle']
  ),
  updated_at timestamptz not null default now()
);

create table public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references public.profiles (id) on delete cascade,
  goals text[] not null,
  location text not null check (location in ('home', 'gym')),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  starts_on date not null,
  ends_on date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (id, user_id)
);
create index workout_plans_user_id_idx on public.workout_plans (user_id);
create unique index workout_plans_one_active_idx
  on public.workout_plans (user_id) where is_active;

-- The two-column foreign keys stop anyone attaching rows to another person's data.
create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  user_id uuid not null default auth.uid()
    references public.profiles (id) on delete cascade,
  task_id uuid unique,
  session_date date not null,
  focus text not null check (
    focus in ('abs', 'full_body', 'upper', 'lower', 'cardio', 'mobility')
  ),
  estimated_minutes smallint not null check (estimated_minutes between 1 and 180),
  completed_at timestamptz,
  unique (id, user_id),
  foreign key (plan_id, user_id)
    references public.workout_plans (id, user_id) on delete cascade,
  foreign key (task_id, user_id)
    references public.tasks (id, owner_id) on delete set null (task_id)
);
create index workout_sessions_plan_id_idx on public.workout_sessions (plan_id);
create index workout_sessions_user_id_date_idx
  on public.workout_sessions (user_id, session_date);

-- The exercises in a session, and the log of what was actually done.
create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null default auth.uid()
    references public.profiles (id) on delete cascade,
  position smallint not null check (position >= 0),
  -- Matches an exercise in the app's built-in library.
  exercise_key text not null check (exercise_key ~ '^[a-z0-9_]{2,50}$'),
  sets smallint not null check (sets between 1 and 20),
  reps smallint check (reps between 1 and 200),
  seconds smallint check (seconds between 1 and 3600),
  rest_seconds smallint not null default 45 check (rest_seconds between 0 and 600),
  sets_done smallint not null default 0,
  weight_kg numeric(5, 2) check (weight_kg >= 0),
  -- An exercise is counted or timed, never both.
  check (num_nonnulls(reps, seconds) = 1),
  check (sets_done between 0 and sets),
  unique (session_id, position),
  foreign key (session_id, user_id)
    references public.workout_sessions (id, user_id) on delete cascade
);
create index workout_exercises_user_id_idx on public.workout_exercises (user_id);
