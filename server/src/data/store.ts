import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSchema } from '../types/index.js';
import { createSeedData } from './seed.js';
import {
  getSupabaseStatus,
  loadStateFromSupabase,
  pushStateToSupabase,
  supabase,
} from './supabase.js';

const dataDir = path.resolve(process.cwd(), 'data');
const dbFile = path.join(dataDir, 'nivasa.db.json');

function writeLocalDb(data: DatabaseSchema): void {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(dbFile, JSON.stringify(data, null, 2), 'utf8');
}

function loadDb(): DatabaseSchema {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(dbFile)) {
    const seeded = createSeedData();
    writeLocalDb(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(dbFile, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    parsed.gateRequests = Array.isArray(parsed.gateRequests) ? parsed.gateRequests : [];
    return parsed;
  } catch {
    const seeded = createSeedData();
    writeLocalDb(seeded);
    return seeded;
  }
}

export const db: DatabaseSchema = loadDb();

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncInFlight = false;
let pendingSync = false;

async function flushSupabaseSync(): Promise<void> {
  if (!supabase) return;
  if (syncInFlight) {
    pendingSync = true;
    return;
  }
  syncInFlight = true;
  try {
    await pushStateToSupabase(db);
  } finally {
    syncInFlight = false;
    if (pendingSync) {
      pendingSync = false;
      void flushSupabaseSync();
    }
  }
}

function scheduleSupabaseSync(): void {
  if (!supabase) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void flushSupabaseSync();
  }, 250);
}

/**
 * Hydrates in-memory `db` from Supabase on server startup when configured
 * and ready; otherwise seeds Supabase with current local data or falls back
 * gracefully to local JSON persistence.
 */
export async function initStore(): Promise<void> {
  if (!supabase) {
    console.log('[NIVASA DB] Using local JSON store (SUPABASE_URL not configured).');
    return;
  }

  const remote = await loadStateFromSupabase();
  if (remote) {
    // Hydrate in-place so existing route imports keep the live reference
    const normalized: DatabaseSchema = {
      ...remote,
      gateRequests: Array.isArray(remote.gateRequests) ? remote.gateRequests : [],
    };
    Object.assign(db, normalized);
    writeLocalDb(db);
    console.log('[NIVASA DB] Hydrated live data from Supabase (table: nivasa_state).');
    return;
  }

  const st = getSupabaseStatus();
  if (st.connected && st.tableReady) {
    const seeded = await pushStateToSupabase(db);
    if (seeded) {
      console.log('[NIVASA DB] Connected to Supabase — seeded initial NIVASA state.');
    }
    return;
  }

  console.warn(
    `[NIVASA DB] Supabase configured but not ready (${st.error ?? 'unknown error'}). ` +
      'Run supabase/setup_sync.sql in your Supabase SQL Editor, then restart the server. ' +
      'Falling back to local JSON store for now.'
  );
}

export function saveDb(): void {
  writeLocalDb(db);
  scheduleSupabaseSync();
}
