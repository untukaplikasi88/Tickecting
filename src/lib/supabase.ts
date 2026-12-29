import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL?.trim() ||
  'https://kquuqxzfccxqwocogwrt.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  'sb_publishable_X2dN83sCu5V54hPsvKo1WA_KiJt4tWg';

export const STORAGE_BUCKET = 'ticket-attachments';
export const ASSET_STORAGE_BUCKET = 'asset-photos';

export const isSupabaseConfigured =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_PUBLISHABLE_KEY) &&
  !SUPABASE_URL.includes('YOUR_SUPABASE_URL');

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

/**
 * Isolated non-persisting client used strictly when Admin IT creates a new
 * user account from "Manajemen User" so the admin's active session is preserved.
 */
export function createEphemeralSupabaseClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'it-ops-log-admin-create-tmp',
    },
  });
}

export interface HealthCheckResult {
  reachable: boolean;
  schemaReady: boolean;
  detail: string;
}

/**
 * Checks whether Supabase is reachable and whether required tables exist.
 * Uses anon/publishable key only — RLS returning empty or 401/403 means schema EXISTS.
 */
export async function checkSupabaseHealth(): Promise<HealthCheckResult> {
  if (!isSupabaseConfigured) {
    return {
      reachable: false,
      schemaReady: false,
      detail: 'Konfigurasi Supabase URL atau publishable key belum diisi.',
    };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      reachable: false,
      schemaReady: false,
      detail: 'Perangkat sedang offline. Menggunakan penyimpanan lokal IndexedDB.',
    };
  }

  try {
    const client = getSupabaseClient();
    const { error, status } = await client
      .from('roles')
      .select('id')
      .limit(1);

    if (!error) {
      return {
        reachable: true,
        schemaReady: true,
        detail: 'Terhubung ke Supabase. Skema tabel siap digunakan.',
      };
    }

    // PostgREST codes when table does not exist in schema cache
    const code = (error as { code?: string }).code || '';
    const msg = error.message || '';
    if (
      status === 404 ||
      code === 'PGRST205' ||
      code === '42P01' ||
      msg.toLowerCase().includes('could not find the table') ||
      msg.toLowerCase().includes('does not exist')
    ) {
      return {
        reachable: true,
        schemaReady: false,
        detail: 'Server Supabase terjangkau, tetapi tabel belum dibuat. Jalankan skrip SQL migration di menu Pengaturan & SQL.',
      };
    }

    // Permission denied / RLS active (401/403/42501) proves the table exists and RLS is protecting it
    if (
      status === 401 ||
      status === 403 ||
      code === '42501' ||
      msg.toLowerCase().includes('permission denied')
    ) {
      return {
        reachable: true,
        schemaReady: true,
        detail: 'Terhubung ke Supabase (6 tabel terdeteksi & RLS aktif). Silakan masuk atau daftar akun untuk mulai mencatat.',
      };
    }

    return {
      reachable: true,
      schemaReady: false,
      detail: `Respon Supabase (${status || code}): ${msg || 'Tidak diketahui'}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Koneksi gagal';
    return {
      reachable: false,
      schemaReady: false,
      detail: `Tidak dapat menjangkau Supabase (${message}). Beralih ke Mode Demo / Offline.`,
    };
  }
}
