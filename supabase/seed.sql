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
