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
