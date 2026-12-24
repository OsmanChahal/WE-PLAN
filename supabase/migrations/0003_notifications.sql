-- Notifications: which phones to reach, what each person wants, and what was sent.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- One row per installed app. The endpoint is the phone's secret push address.
  endpoint text not null unique
    check (endpoint ~ '^https://' and char_length(endpoint) <= 2000),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  daily_summary boolean not null default true,
  weekly_summary boolean not null default true,
  reminders boolean not null default true,
  reactions boolean not null default true,
  updated_at timestamptz not null default now()
);

-- The sender adds a row here before sending. The unique rule makes a repeat
-- impossible, even if two runs overlap.
create table public.notification_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null
    check (kind in ('daily_summary', 'weekly_summary', 'reminder', 'reaction')),
  -- The room or task it is about.
  reference_id uuid not null,
  for_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, kind, reference_id, for_date)
);
