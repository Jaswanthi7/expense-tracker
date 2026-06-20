-- Local-only stubs that emulate the Supabase-managed objects our migrations
-- depend on (auth schema, auth.users, auth.uid(), extensions schema).
-- On a real Supabase project these already exist — DO NOT run this there.

create schema if not exists auth;
create schema if not exists extensions;

-- Minimal stand-in for auth.users (only the columns our trigger reads).
create table if not exists auth.users (
  id                  uuid primary key default gen_random_uuid(),
  email               text not null,
  raw_user_meta_data  jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now()
);

-- auth.uid() resolves the current request's user id from a GUC we set in tests.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
