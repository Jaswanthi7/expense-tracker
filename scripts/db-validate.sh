#!/usr/bin/env bash
# Spin up a throwaway local Postgres, apply all migrations + seed against
# Supabase stubs, and run functional tests. Proves the SQL is valid without
# needing Docker or a live Supabase project. Self-cleaning.
set -euo pipefail

# macOS + Homebrew Postgres aborts with "postmaster became multithreaded"
# unless a concrete locale is set. C is always valid.
export LC_ALL=C LANG=C

PG_BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@15/bin}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
TMP="$(mktemp -d)"
DATADIR="$TMP/data"
PORT="${PGPORT:-54399}"
export PGHOST="$TMP" PGPORT="$PORT" PGDATABASE=postgres

cleanup() {
  "$PG_BIN/pg_ctl" -D "$DATADIR" stop -m immediate >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

echo "==> initdb"
"$PG_BIN/initdb" -D "$DATADIR" -U postgres --auth=trust >/dev/null

echo "==> start postgres (socket-only, port $PORT)"
"$PG_BIN/pg_ctl" -D "$DATADIR" \
  -o "-k $TMP -p $PORT -c listen_addresses=''" -w start >/dev/null

PSQL=("$PG_BIN/psql" -v ON_ERROR_STOP=1 -X -q -U postgres)

echo "==> roles + stubs"
"${PSQL[@]}" -c "create role anon; create role authenticated; create role service_role;" >/dev/null
"${PSQL[@]}" -f "$ROOT/scripts/_supabase_stubs.sql" >/dev/null

echo "==> migrations"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "    - $(basename "$f")"
  "${PSQL[@]}" -f "$f" >/dev/null
done

echo "==> grants (mirror Supabase's default role privileges)"
"${PSQL[@]}" >/dev/null <<'SQL'
grant usage on schema public, extensions, auth to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant select on all tables in schema public to anon;
SQL

echo "==> seed"
"${PSQL[@]}" -f "$ROOT/supabase/seed.sql" >/dev/null

echo "==> functional tests"
"${PSQL[@]}" -f "$ROOT/scripts/_functional_test.sql"

echo "==> OK: schema applies cleanly and all tests pass"
