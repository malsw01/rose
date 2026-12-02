-- Rose sync. Run once in the Supabase SQL editor. Then turn off public sign-ups.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  secrets_cipher text,
  e2e_salt text,
  e2e_check text,
  updated_at timestamptz not null default now()
);
create table if not exists public.records (
  user_id uuid not null references auth.users(id) on delete cascade,
  collection text not null,
  id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, collection, id)
);
create table if not exists public.remote_commands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued',
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.records enable row level security;
alter table public.remote_commands enable row level security;
do $$ begin
  create policy "own profile" on public.profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "own records" on public.records for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "own commands" on public.remote_commands for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
exception when duplicate_object then null; end $$;
