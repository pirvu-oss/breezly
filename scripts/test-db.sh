#!/usr/bin/env bash
# Runs the pgTAP suite. With the Supabase stack up (`supabase start`) use `supabase test db`.
# Without Docker: plain local Postgres + supabase/tests/local/supabase_shim.sql.
set -euo pipefail
cd "$(dirname "$0")/.."
export PGHOST=${PGHOST:-localhost} PGUSER=${PGUSER:-postgres} PGPASSWORD=${PGPASSWORD:-postgres}
DB=beezly_test
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
q() { psql -q -v ON_ERROR_STOP=1 -d $DB "$@" >/dev/null; }
q -f supabase/tests/local/supabase_shim.sql
for f in supabase/migrations/*.sql; do
  # pg_cron / pg_net only exist on Supabase; skip the scheduling migration locally.
  grep -q "^-- requires: supabase-platform" "$f" && continue
  q -f "$f"
done
q -f supabase/seed.sql
if q -c "create extension if not exists pgtap" 2>/dev/null && command -v pg_prove >/dev/null; then
  pg_prove -d $DB supabase/tests/*.sql
else
  # No pgTAP here: run each file with scripts/minitap.sql; any failed check stops with its message.
  q -f scripts/minitap.sql
  for f in supabase/tests/*_test.sql; do psql -q -v ON_ERROR_STOP=1 -d $DB -f "$f" | grep -c "^ ok" | sed "s|^|$f: |"; done
fi
