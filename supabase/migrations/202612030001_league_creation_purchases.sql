begin;
create table if not exists public.hq_app_store_transactions (
  transaction_id text primary key,
  original_transaction_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null check (product_id = 'co.pickemhq.app.league_creation'),
  environment text not null check (environment in ('Production','Sandbox','Xcode')),
  purchased_at timestamptz not null,
  status text not null default 'available' check (status in ('available','processing','used','revoked')),
  reservation_token uuid,
  reserved_at timestamptz,
  league_id uuid references public.hq_leagues(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists hq_app_store_transactions_user on public.hq_app_store_transactions(user_id,created_at desc);
alter table public.hq_app_store_transactions enable row level security;
revoke all on public.hq_app_store_transactions from public,anon,authenticated;
grant select,insert,update,delete on public.hq_app_store_transactions to service_role;
comment on table public.hq_app_store_transactions is 'Server-verified, one-time Apple purchases used to create Pickem HQ leagues.';
commit;
