# Expense Tracker

A full-stack expense tracking app built with **Next.js 15 (App Router) + TypeScript + Tailwind CSS + Supabase**. Email/password auth, per-user data isolation enforced by Postgres **Row Level Security**, and full CRUD for transactions and categories.

> Status: the database schema is validated against real Postgres, and the app
> type-checks, production-builds, and boots cleanly. The only step left to make
> it _live_ is connecting your own Supabase project (2 keys) — see
> **[Connect Supabase](#2-connect-supabase)** below.

---

## Features

- 🔐 **Auth** — email/password sign up, sign in, sign out (Supabase Auth + SSR cookies)
- 🛡️ **Route protection** — middleware redirects signed-out users to `/login`
- 📊 **Dashboard** — income / expense / balance totals, top spending categories, recent activity
- 💸 **Transactions** — create, edit, delete; income vs expense; category + subcategory
- 🏷️ **Categories** — shared system defaults (read-only) + your own categories & subcategories
- 🧱 **RLS** — every row is scoped to its owner at the database level, not just the UI

## Tech stack

| Layer    | Choice                                        |
|----------|-----------------------------------------------|
| Framework| Next.js 15 (App Router, Server Components, Server Actions) |
| Language | TypeScript (strict)                           |
| Styling  | Tailwind CSS v4                               |
| Backend  | Supabase (Postgres + Auth)                    |
| Client   | `@supabase/ssr` (cookie-based sessions)       |

## Project structure

```
expense-tracker/
├── src/
│   ├── app/
│   │   ├── (app)/                 # protected area (shared layout + auth guard)
│   │   │   ├── dashboard/         # summary + charts
│   │   │   ├── transactions/      # list, create, [id]/edit, actions.ts
│   │   │   ├── categories/        # manage categories/subcategories, actions.ts
│   │   │   └── layout.tsx         # sidebar nav, fetches profile
│   │   ├── auth/actions.ts        # signIn / signUp / signOut server actions
│   │   ├── login/ · signup/       # auth pages
│   │   ├── layout.tsx · page.tsx  # root layout + redirect
│   │   └── globals.css
│   ├── components/                # AuthForm, TransactionForm, CategoryForm, AppNav
│   └── lib/
│       ├── supabase/{client,server,middleware}.ts   # 3 SSR client factories
│       ├── database.types.ts      # typed schema (regenerate via `npm run db:types`)
│       └── format.ts              # money/date helpers
├── middleware.ts                  # session refresh + route protection
├── supabase/
│   ├── migrations/                # 4 ordered SQL migrations (schema + RLS)
│   ├── seed.sql                   # default categories
│   └── config.toml
└── scripts/db-validate.sh         # spins up throwaway Postgres, applies + tests the schema
```

## Database

Four tables, all under RLS. See [supabase/README.md](supabase/README.md) for the full schema write-up.

```
auth.users ─1:1─ profiles ─1:N─ categories ─1:N─ subcategories
                     └─1:N─ transactions ─→ category (+ subcategory)
```

- Money is `numeric(14,2)` (never float).
- A signup trigger auto-creates the matching `profiles` row.
- A trigger guarantees a transaction's subcategory actually belongs to its category.
- System default categories (`user_id IS NULL`) are readable by all, editable by none.

---

## Getting started

### 0. Prerequisites
- Node.js 18.18+ (this was built/tested on Node via Homebrew)
- A free [Supabase](https://supabase.com) account
- Optional: the [Supabase CLI](https://supabase.com/docs/guides/cli) (`brew install supabase/tap/supabase`)

### 1. Install
```bash
npm install
```

### 2. Connect Supabase
1. Create a project at https://supabase.com/dashboard.
2. **Project Settings → API** — copy the **Project URL** and the **anon public** key.
3. Create `.env.local` (copy `.env.local.example`) and paste them in:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

### 3. Apply the schema
**Option A — Supabase CLI (recommended):**
```bash
supabase link --project-ref YOUR-ref
supabase db push          # applies supabase/migrations/*
# then run supabase/seed.sql once (SQL editor or psql) for default categories
```
**Option B — Dashboard SQL editor:**
Open each file in `supabase/migrations/` in order, then `supabase/seed.sql`, and run them.

### 4. (Dev convenience) Email confirmation
For quick local testing, disable email confirmation:
**Authentication → Providers → Email → turn off "Confirm email"**. Then sign-up
logs you straight in. (Leave it on for production.)

### 5. Run
```bash
npm run dev      # http://localhost:3000
```
Sign up, and you'll land on the dashboard with the default categories ready to use.

---

## Scripts

| Command              | What it does                                                        |
|----------------------|---------------------------------------------------------------------|
| `npm run dev`        | Start the dev server                                                |
| `npm run build`      | Production build (fails on type errors)                             |
| `npm run typecheck`  | `tsc --noEmit`                                                       |
| `npm run db:validate`| Spin up a throwaway local Postgres, apply all migrations + seed, run functional tests (auth trigger, integrity trigger, **RLS isolation**). No Docker needed. |
| `npm run db:types`   | Regenerate `src/lib/database.types.ts` from a linked Supabase project |

### Local schema validation

`npm run db:validate` proves the SQL is correct without a live Supabase project:
it stubs the Supabase-managed `auth`/`extensions` objects, applies every
migration + the seed, then asserts that the signup trigger provisions a profile,
the subcategory integrity trigger rejects mismatched data, and **RLS prevents
one user from seeing another's rows**. Requires PostgreSQL 15
(`brew install postgresql@15`).

---

## How auth + RLS fit together

1. `middleware.ts` runs on every request, refreshes the Supabase session cookie,
   and redirects signed-out users away from protected routes.
2. Server Components / Actions use `lib/supabase/server.ts` (reads the session
   from cookies) so queries run **as the logged-in user**.
3. Postgres RLS policies (`supabase/migrations/...rls_policies.sql`) enforce
   `auth.uid() = user_id` on every table — so even a crafted request can only
   touch the caller's own rows. The UI is convenience; the database is the guard.
