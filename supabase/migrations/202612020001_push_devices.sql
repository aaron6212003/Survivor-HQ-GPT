-- Registered iPhone devices and the notification choices saved for each device.
create table if not exists public.hq_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  platform text not null default 'ios' check (platform in ('ios')),
  preferences jsonb not null default '{"favoriteTeam":false,"survivorResults":true}'::jsonb,
  favorite_team text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, token)
);

alter table public.hq_push_devices enable row level security;
revoke all on public.hq_push_devices from anon, authenticated;
grant all on public.hq_push_devices to service_role;

create index if not exists hq_push_devices_user_idx on public.hq_push_devices (user_id);
create index if not exists hq_push_devices_favorite_team_idx on public.hq_push_devices (favorite_team) where favorite_team is not null;
