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
