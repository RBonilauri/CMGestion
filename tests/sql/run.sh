#!/bin/sh
# Lance les migrations et les tests SQL sur un Postgres jetable.
set -e
D=$(mktemp -d); PG=/usr/lib/postgresql/16/bin
chown postgres "$D" 2>/dev/null || true
su postgres -c "$PG/initdb -D $D/data -A trust >/dev/null && $PG/pg_ctl -D $D/data -o '-k $D -p 54329 -c listen_addresses=' -l $D/log start >/dev/null"
trap "su postgres -c '$PG/pg_ctl -D $D/data stop -m fast >/dev/null'; rm -rf $D" EXIT
Q="psql -h $D -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
cd "$(dirname "$0")/../.."
$Q -f tests/sql/supabase-stub.sql
for f in supabase/migrations/*.sql; do case $f in *004_hardening*|*006_service*|*009_mixed*) grep -v "service_role" "$f" | grep -v "^create extension" | $Q; continue;; esac; grep -v "^create extension" "$f" | $Q; done  # extensions imitées dans le stub
$Q -f supabase/seed.sql
for t in tests/sql/rls.sql tests/sql/sync.sql; do $Q -f $t 2>&1 | sed "s/^psql:[^ ]* //"; done
