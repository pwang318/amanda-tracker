# RM 2027 integration tests (run locally)

These run against a local PostgreSQL copy of the production schema (never production itself).

1. Load the production table definitions, then apply `supabase/migrations/20261217190000_rm_2027_retention_growth.sql`
   and `20261217200000_rm_2027_profile_actions.sql`, then load a data copy.
2. `psql -f db.test.sql` — 29 database checks (case idempotency, escalation, 14/30/60/90 boundaries, duplicate
   leads, closings never reset inactivity, atomic + idempotent outreach save, suppression, planning counts,
   verified recovery).
3. `node browser.test.js` — 36 browser checks of the five-tab workspace (real index.html) with Supabase
   requests answered by `postgrest-emulator.js` against the local database.

Real agent data must never be committed to this public repository.
