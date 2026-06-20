-- ============================================================
-- BUNDLED SCHEMA + SEED for expense-tracker
-- Paste this whole file into the Supabase Dashboard SQL editor
--   (Project -> SQL Editor -> New query -> paste -> Run)
-- Safe to run once on a fresh project. Order matters; do not reorder.
-- ============================================================


-- >>> 20260620000001_initial_schema.sql >>>
-- ============================================================================
-- Migration: Initial schema — extensions, helpers, profiles
-- Expense tracking application
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Extensions
-- ----------------------------------------------------------------------------
create extension if not exists "pgcrypto" with schema extensions;   -- gen_random_uuid()
create extension if not exists "citext"   with schema extensions;   -- case-insensitive text

-- ----------------------------------------------------------------------------
-- Shared helper: keep updated_at in sync on every UPDATE
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Table: profiles  (1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  email           extensions.citext not null,
  full_name       text,
  avatar_url      text,
  -- ISO 4217 currency code used to display/aggregate this user's money
  currency_code   char(3) not null default 'USD'
                    check (currency_code ~ '^[A-Z]{3}$'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.profiles is 'Public profile data, one row per auth user.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Auto-provision a profile when a new auth user is created
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
-- <<< end 20260620000001_initial_schema.sql <<<


-- >>> 20260620000002_categories.sql >>>
-- ============================================================================
-- Migration: Categories & subcategories
-- ============================================================================

-- Transaction direction enum, reused by categories and transactions.
create type public.transaction_kind as enum ('income', 'expense');

-- ----------------------------------------------------------------------------
-- Table: categories
--   user_id NULL  => system/default category, readable by everyone.
--   user_id set   => private to that user.
-- ----------------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default extensions.gen_random_uuid(),
  user_id     uuid references public.profiles (id) on delete cascade,
  name        text not null check (char_length(trim(name)) between 1 and 60),
  kind        public.transaction_kind not null default 'expense',
  icon        text,                         -- icon name / emoji for the UI
  color       text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  is_system   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.categories is
  'Top-level transaction categories. Rows with NULL user_id are shared system defaults.';

-- A user cannot have two categories with the same name + kind.
-- System defaults (user_id NULL) are deduplicated separately.
create unique index categories_user_name_kind_uniq
  on public.categories (user_id, lower(name), kind)
  where user_id is not null;

create unique index categories_system_name_kind_uniq
  on public.categories (lower(name), kind)
  where user_id is null;

create index categories_user_id_idx on public.categories (user_id);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Table: subcategories
-- ----------------------------------------------------------------------------
create table public.subcategories (
  id            uuid primary key default extensions.gen_random_uuid(),
  category_id   uuid not null references public.categories (id) on delete cascade,
  user_id       uuid references public.profiles (id) on delete cascade,
  name          text not null check (char_length(trim(name)) between 1 and 60),
  icon          text,
  is_system     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.subcategories is
  'Second-level grouping nested under a category.';

create unique index subcategories_cat_name_uniq
  on public.subcategories (category_id, lower(name));

create index subcategories_category_id_idx on public.subcategories (category_id);
create index subcategories_user_id_idx     on public.subcategories (user_id);

create trigger subcategories_set_updated_at
  before update on public.subcategories
  for each row execute function public.set_updated_at();
-- <<< end 20260620000002_categories.sql <<<


-- >>> 20260620000003_transactions.sql >>>
-- ============================================================================
-- Migration: Transactions
-- ============================================================================

create table public.transactions (
  id                uuid primary key default extensions.gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  category_id       uuid references public.categories (id) on delete set null,
  subcategory_id    uuid references public.subcategories (id) on delete set null,

  kind              public.transaction_kind not null default 'expense',
  -- Stored as exact numeric money; never use float for currency.
  amount            numeric(14,2) not null check (amount > 0),
  currency_code     char(3) not null default 'USD'
                      check (currency_code ~ '^[A-Z]{3}$'),

  description       text check (description is null or char_length(description) <= 500),
  notes             text,
  -- Calendar date the money moved (separate from row creation time).
  occurred_on       date not null default current_date,

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.transactions is 'Individual income/expense entries.';

create index transactions_user_id_idx        on public.transactions (user_id);
-- Matches the app's default "newest first" ordering (occurred_on desc,
-- created_at desc) so the list query is an ordered index scan, no extra sort.
create index transactions_user_date_idx
  on public.transactions (user_id, occurred_on desc, created_at desc);
create index transactions_category_id_idx    on public.transactions (category_id);
create index transactions_subcategory_id_idx on public.transactions (subcategory_id);

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Integrity trigger: a subcategory must belong to the chosen category.
-- ----------------------------------------------------------------------------
create or replace function public.check_transaction_subcategory()
returns trigger
language plpgsql
as $$
begin
  if new.subcategory_id is not null then
    if new.category_id is null then
      raise exception 'category_id is required when subcategory_id is set';
    end if;
    if not exists (
      select 1 from public.subcategories s
      where s.id = new.subcategory_id
        and s.category_id = new.category_id
    ) then
      raise exception 'subcategory % does not belong to category %',
        new.subcategory_id, new.category_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger transactions_check_subcategory
  before insert or update on public.transactions
  for each row execute function public.check_transaction_subcategory();
-- <<< end 20260620000003_transactions.sql <<<


-- >>> 20260620000004_rls_policies.sql >>>
-- ============================================================================
-- Migration: Row Level Security
-- Each user can only see and mutate their own rows. System default
-- categories/subcategories (user_id IS NULL) are read-only to everyone.
-- ============================================================================

alter table public.profiles      enable row level security;
alter table public.categories    enable row level security;
alter table public.subcategories enable row level security;
alter table public.transactions  enable row level security;

-- ----------------------------------------------------------------------------
-- profiles
-- ----------------------------------------------------------------------------
create policy "Profiles are viewable by their owner"
  on public.profiles for select
  using ( (select auth.uid()) = id );

create policy "Users can update their own profile"
  on public.profiles for update
  using      ( (select auth.uid()) = id )
  with check ( (select auth.uid()) = id );

-- INSERT is handled by the handle_new_user() trigger (security definer).
-- Profiles are never deleted directly; they cascade from auth.users.

-- ----------------------------------------------------------------------------
-- categories
-- ----------------------------------------------------------------------------
create policy "Categories: read own and system defaults"
  on public.categories for select
  using ( user_id is null or (select auth.uid()) = user_id );

create policy "Categories: insert own"
  on public.categories for insert
  with check ( (select auth.uid()) = user_id and is_system = false );

create policy "Categories: update own"
  on public.categories for update
  using      ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id and is_system = false );

create policy "Categories: delete own"
  on public.categories for delete
  using ( (select auth.uid()) = user_id );

-- ----------------------------------------------------------------------------
-- subcategories
-- ----------------------------------------------------------------------------
create policy "Subcategories: read own and system defaults"
  on public.subcategories for select
  using ( user_id is null or (select auth.uid()) = user_id );

create policy "Subcategories: insert own"
  on public.subcategories for insert
  with check (
    (select auth.uid()) = user_id
    and is_system = false
    -- the parent category must be visible to this user
    and exists (
      select 1 from public.categories c
      where c.id = category_id
        and (c.user_id is null or c.user_id = (select auth.uid()))
    )
  );

create policy "Subcategories: update own"
  on public.subcategories for update
  using ( (select auth.uid()) = user_id )
  with check (
    (select auth.uid()) = user_id
    and is_system = false
    -- can only (re)parent to a category the user is allowed to see
    and exists (
      select 1 from public.categories c
      where c.id = category_id
        and (c.user_id is null or c.user_id = (select auth.uid()))
    )
  );

create policy "Subcategories: delete own"
  on public.subcategories for delete
  using ( (select auth.uid()) = user_id );

-- ----------------------------------------------------------------------------
-- transactions
-- ----------------------------------------------------------------------------
create policy "Transactions: read own"
  on public.transactions for select
  using ( (select auth.uid()) = user_id );

create policy "Transactions: insert own"
  on public.transactions for insert
  with check ( (select auth.uid()) = user_id );

create policy "Transactions: update own"
  on public.transactions for update
  using      ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "Transactions: delete own"
  on public.transactions for delete
  using ( (select auth.uid()) = user_id );
-- <<< end 20260620000004_rls_policies.sql <<<


-- >>> seed.sql >>>
-- ============================================================================
-- Seed: system default categories & subcategories (user_id = NULL)
-- These are visible to every user as read-only starting points.
-- Safe to run repeatedly (idempotent via unique indexes + ON CONFLICT).
-- ============================================================================

-- Expense categories ---------------------------------------------------------
insert into public.categories (name, kind, icon, color, is_system) values
  ('Food & Dining',   'expense', '🍽️', '#F97316', true),
  ('Transportation',  'expense', '🚗', '#3B82F6', true),
  ('Housing',         'expense', '🏠', '#8B5CF6', true),
  ('Utilities',       'expense', '💡', '#EAB308', true),
  ('Shopping',        'expense', '🛍️', '#EC4899', true),
  ('Entertainment',   'expense', '🎬', '#14B8A6', true),
  ('Health',          'expense', '🩺', '#EF4444', true),
  ('Travel',          'expense', '✈️', '#06B6D4', true),
  ('Education',       'expense', '📚', '#6366F1', true),
  ('Other',           'expense', '📦', '#64748B', true)
on conflict do nothing;

-- Income categories ----------------------------------------------------------
insert into public.categories (name, kind, icon, color, is_system) values
  ('Salary',          'income', '💼', '#22C55E', true),
  ('Freelance',       'income', '🧑‍💻', '#10B981', true),
  ('Investments',     'income', '📈', '#0EA5E9', true),
  ('Gifts',           'income', '🎁', '#A855F7', true),
  ('Other Income',    'income', '💰', '#84CC16', true)
on conflict do nothing;

-- Subcategories for a couple of common expense categories ---------------------
insert into public.subcategories (category_id, name, is_system)
select c.id, sub.name, true
from public.categories c
join (values
  ('Food & Dining',  'Groceries'),
  ('Food & Dining',  'Restaurants'),
  ('Food & Dining',  'Coffee'),
  ('Transportation', 'Fuel'),
  ('Transportation', 'Public Transit'),
  ('Transportation', 'Ride Share'),
  ('Utilities',      'Electricity'),
  ('Utilities',      'Water'),
  ('Utilities',      'Internet')
) as sub(category_name, name)
  on sub.category_name = c.name
where c.user_id is null and c.is_system = true
on conflict do nothing;
-- <<< end seed.sql <<<

