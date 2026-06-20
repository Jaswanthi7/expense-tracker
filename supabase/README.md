# Expense Tracker — Database Schema

Supabase / PostgreSQL schema for an expense tracking app.

## Entity model

```
auth.users (Supabase managed)
   │ 1:1 (trigger-created)
   ▼
profiles ──────────────┐
   │ 1:N               │ 1:N
   ▼                   ▼
categories          transactions
   │ 1:N            ▲  ▲
   ▼                │  │
subcategories ──────┘  │  (subcategory must belong to the transaction's category)
   └───────────────────┘
```

| Table           | Purpose                                                        |
|-----------------|----------------------------------------------------------------|
| `profiles`      | One row per auth user (email, name, avatar, currency).         |
| `categories`    | Top-level groups. `user_id IS NULL` ⇒ shared system defaults.  |
| `subcategories` | Second level nested under a category.                          |
| `transactions`  | Income/expense entries linked to a category (+ subcategory).   |

## Key design points

- **Money** is `numeric(14,2)` — never floating point.
- **`transaction_kind`** enum (`income` | `expense`) is shared by categories and transactions.
- **System defaults**: categories/subcategories with `user_id IS NULL` are readable by all users but editable by none (enforced via RLS + `is_system`). Seeded in `seed.sql`.
- **Profile provisioning**: `handle_new_user()` runs on `auth.users` insert to create the matching profile row.
- **`updated_at`** is maintained by the shared `set_updated_at()` trigger on every table.
- **Subcategory integrity**: a trigger guarantees a transaction's `subcategory_id` actually belongs to its `category_id`.
- **Deletes**: removing a category/subcategory sets the transaction's reference to `NULL` (history is preserved) rather than deleting the transaction.

## Row Level Security

RLS is enabled on all four tables. The rule is uniform: a user can only
read/write rows where `auth.uid() = user_id`, plus read-only access to system
default categories/subcategories. `auth.uid()` is wrapped in a subselect in
every policy so Postgres caches it per-statement (recommended for performance).

## Migrations

Applied in filename order:

1. `20260620000001_initial_schema.sql` — extensions, helpers, `profiles`, auth trigger
2. `20260620000002_categories.sql` — `transaction_kind` enum, `categories`, `subcategories`
3. `20260620000003_transactions.sql` — `transactions` + integrity trigger
4. `20260620000004_rls_policies.sql` — RLS policies for all tables

## Running

```bash
supabase start          # local stack
supabase db reset       # apply all migrations + seed.sql
# or against a linked project:
supabase db push
```
