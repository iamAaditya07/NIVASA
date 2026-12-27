import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import type { DatabaseSchema } from '../types/index.js';

const STATE_TABLE = 'nivasa_state';
const STATE_ROW_ID = 'primary';

const activeKey = env.supabaseServiceRoleKey || env.supabaseAnonKey;

export const supabase: SupabaseClient | null =
  env.supabaseUrl && activeKey
    ? createClient(env.supabaseUrl, activeKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
    : null;

export interface SupabaseSyncStatus {
  configured: boolean;
  keyType: 'SERVICE_ROLE' | 'PUBLISHABLE_OR_ANON' | 'NONE';
  connected: boolean;
  tableReady: boolean;
  lastSyncedAt: string | null;
  error: string | null;
}

const status: SupabaseSyncStatus = {
  configured: Boolean(supabase),
  keyType: env.supabaseServiceRoleKey
    ? 'SERVICE_ROLE'
    : env.supabaseAnonKey
      ? 'PUBLISHABLE_OR_ANON'
      : 'NONE',
  connected: false,
  tableReady: false,
  lastSyncedAt: null,
  error: null,
};

export function getSupabaseStatus(): SupabaseSyncStatus {
  return { ...status };
}

export async function loadStateFromSupabase(): Promise<DatabaseSchema | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from(STATE_TABLE)
      .select('data, updated_at')
      .eq('id', STATE_ROW_ID)
      .maybeSingle();

    if (error) {
      status.connected = false;
      status.tableReady = error.code !== 'PGRST205';
      status.error = `${error.code ?? 'ERR'}: ${error.message}`;
      return null;
    }

    status.connected = true;
    status.tableReady = true;
    status.error = null;
    if (data?.updated_at) status.lastSyncedAt = String(data.updated_at);

    if (data?.data && typeof data.data === 'object' && Array.isArray((data.data as DatabaseSchema).users)) {
      return data.data as DatabaseSchema;
    }
    return null;
  } catch (err) {
    status.connected = false;
    status.error = err instanceof Error ? err.message : 'Unable to reach Supabase';
    return null;
  }
}

export async function pushStateToSupabase(payload: DatabaseSchema): Promise<boolean> {
  if (!supabase) return false;
  try {
    const updatedAt = new Date().toISOString();
    const { error } = await supabase.from(STATE_TABLE).upsert(
      {
        id: STATE_ROW_ID,
        data: payload,
        updated_at: updatedAt,
      },
      { onConflict: 'id' }
    );

    if (error) {
      status.connected = false;
      status.tableReady = error.code !== 'PGRST205';
      status.error = `${error.code ?? 'ERR'}: ${error.message}`;
      return false;
    }

    status.connected = true;
    status.tableReady = true;
    status.lastSyncedAt = updatedAt;
    status.error = null;
    return true;
  } catch (err) {
    status.connected = false;
    status.error = err instanceof Error ? err.message : 'Failed to sync to Supabase';
    return false;
  }
}
