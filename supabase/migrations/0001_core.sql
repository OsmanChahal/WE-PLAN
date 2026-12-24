-- Core tables: people, rooms, tasks and reactions.
-- Row level security, permissions and functions are in 0004_security.sql.

-- What room members can see about each other.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url text check (avatar_url ~ '^https://' and char_length(avatar_url) <= 500),
  -- Changes when a task becomes private, so friends' screens drop it at once.
  tasks_hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- What only the person can see about themselves.
create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  gender text check (gender in ('male', 'female')),
  language text not null default 'en' check (language in ('en', 'ar')),
  timezone text not null default 'UTC',
  onboarded_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  invite_code text not null unique check (invite_code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  -- An IANA name such as Asia/Riyadh, never an offset, so clock changes are handled.
  timezone text not null,
  daily_enabled boolean not null default true,
  daily_time time not null default '21:00',
  weekly_enabled boolean not null default true,
  -- 0 = Sunday, the same numbering as extract(dow ...).
  weekly_day smallint not null default 0 check (weekly_day between 0 and 6),
  weekly_time time not null default '20:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rooms_owner_id_idx on public.rooms (owner_id);

create table public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index room_members_user_id_idx on public.room_members (user_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null default 'task' check (kind in ('task', 'workout')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  emoji text check (char_length(emoji) <= 16),
  color text not null default 'blue'
    check (color in ('blue', 'red', 'yellow', 'green', 'pink')),
  due_date date not null,
  due_time time,
  -- Minutes before due_time. Null means no reminder.
  remind_before smallint check (remind_before between 0 and 1440),
  status text not null default 'todo' check (status in ('todo', 'progress', 'done')),
  progress smallint not null default 0 check (progress between 0 and 100),
  is_private boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (remind_before is null or due_time is not null),
  -- Lets other tables prove that a task belongs to the same person.
  unique (id, owner_id)
);
create index tasks_owner_id_due_date_idx on public.tasks (owner_id, due_date);

create table public.reactions (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('👍', '🔥', '💪', '👏', '❤️')),
  created_at timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index reactions_user_id_idx on public.reactions (user_id);
