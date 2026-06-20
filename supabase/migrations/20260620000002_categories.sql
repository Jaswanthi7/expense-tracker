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
