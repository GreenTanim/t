-- Supabase schema for Telegram bot user balances
-- Run this in Supabase SQL Editor (copy/paste), or use the CLI/migrations.

-- 1) Users table
create table if not exists public.users (
  id bigint generated always as identity primary key,
  telegram_id bigint unique not null,
  username text,
  first_name text,
  last_name text,
  balance integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ensure unique index on telegram_id (redundant with UNIQUE constraint but kept for clarity)
create unique index if not exists users_telegram_id_key on public.users (telegram_id);

-- 2) Optional trigger to keep updated_at fresh on updates
create or replace function public.set_timestamp_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_timestamp_updated_at on public.users;
create trigger set_timestamp_updated_at
before update on public.users
for each row execute function public.set_timestamp_updated_at();

-- 3) Row Level Security (RLS)
-- Keep RLS enabled for production. Since your server uses the Service Role key,
-- it will bypass RLS and can fully read/write.
alter table public.users enable row level security;

-- IMPORTANT: Do NOT add permissive policies in production.
-- If you are testing locally with only the anon key and no Service Role key,
-- you can TEMPORARILY allow all access (for development ONLY) by uncommenting below:
-- create policy "dev_allow_all" on public.users for all using (true) with check (true);
-- To revert later, drop the policy:
-- drop policy if exists "dev_allow_all" on public.users;