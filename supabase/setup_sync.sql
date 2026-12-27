-- =============================================================================
-- NIVASA — Instant Supabase Sync Table Setup
-- Run this SQL inside your Supabase Dashboard → SQL Editor → New Query.
-- This provisions the live state table used by server/src/data/supabase.ts
-- so all hostels, users, Face IDs, fees, outpasses, mess, complaints, notices,
-- lost & found, notifications, and audit logs persist in Supabase PostgreSQL.
-- =============================================================================

create table if not exists public.nivasa_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.nivasa_state enable row level security;

-- Hackathon / Dev policy (works with sb_publishable_... key from your Express server).
-- For production, drop this policy and set SUPABASE_SERVICE_ROLE_KEY in server/.env
-- so only your Node.js backend can read/write this table.
drop policy if exists "nivasa_backend_sync_dev" on public.nivasa_state;
create policy "nivasa_backend_sync_dev"
  on public.nivasa_state
  for all
  using (true)
  with check (true);
