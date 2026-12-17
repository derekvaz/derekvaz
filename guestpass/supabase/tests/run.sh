#!/usr/bin/env bash
# Applies the migration + seed to a throwaway Postgres 16 with PostGIS and runs the RLS behavior checks.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres ./supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
psql -v ON_ERROR_STOP=1 -q -c "drop database if exists gp_test" -c "create database gp_test"
psql -v ON_ERROR_STOP=1 -q -d gp_test -f tests/00_supabase_stub.sql -f migrations/0001_init.sql -f seed.sql
psql -v ON_ERROR_STOP=1 -d gp_test -f tests/10_rls_behavior.sql
