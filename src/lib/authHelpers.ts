export const SYNTHETIC_EMAIL_DOMAIN = 'ops.local';
export const DEFAULT_RESET_PASSWORD_LABEL = '123456';

const USERNAME_REGEX = /^[a-z0-9._]{3,32}$/;

/** Normalizes user input into a lowercase, space-free username candidate. */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '');
}

/** Validates a username: 3–32 chars, lowercase letters, digits, dots, underscores. */
export function validateUsername(raw: string): {
  valid: boolean;
  username: string;
  error?: string;
} {
  const username = normalizeUsername(raw);
  if (!username) {
    return { valid: false, username, error: 'Username wajib diisi.' };
  }
  if (username.includes('@')) {
    return {
      valid: false,
      username,
      error: 'Masukkan username tanpa simbol "@" (contoh: budi.santoso).',
    };
  }
  if (username.length < 3 || username.length > 32) {
    return {
      valid: false,
      username,
      error: 'Username harus terdiri dari 3 sampai 32 karakter.',
    };
  }
  if (!USERNAME_REGEX.test(username)) {
    return {
      valid: false,
      username,
      error: 'Username hanya boleh berisi huruf kecil, angka, titik (.), atau underscore (_).',
    };
  }
  return { valid: true, username };
}

/** Maps a normalized username to its internal synthetic Supabase Auth email. */
export function usernameToSyntheticEmail(rawUsername: string): string {
  const clean = normalizeUsername(rawUsername);
  if (clean.includes('@')) return clean;
  return `${clean}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

/** Derives a displayable username for legacy profiles created before migration 005. */
export function deriveUsernameFromProfile(profile: {
  username?: string | null;
  email: string;
}): string {
  if (profile.username && profile.username.trim()) {
    return normalizeUsername(profile.username);
  }
  const localPart = (profile.email || '').split('@')[0] || '';
  return localPart.toLowerCase().replace(/[^a-z0-9._]/g, '') || profile.email;
}

export type AuthErrorContext =
  | 'login'
  | 'create_user'
  | 'reset_password'
  | 'change_password'
  | 'delete_user'
  | 'general';

/**
 * Extracts raw error string for developer console logging & friendly Indonesian mapping.
 * Handles explicit HTTP status codes (401/403/404/409/500) as well as Auth/PostgREST messages.
 * Technical details stay strictly in console.error — never shown directly to end users.
 */
export function mapAuthErrorMessage(
  err: unknown,
  context: AuthErrorContext = 'general',
  statusCode?: number
): string {
  const raw =
    typeof err === 'string'
      ? err
      : err &&
        typeof err === 'object' &&
        'message' in err &&
        typeof (err as { message: unknown }).message === 'string'
      ? (err as { message: string }).message
      : '';

  const lower = raw.toLowerCase();
  if (raw || statusCode) {
    console.error(`[IT Ops Log][${context}]${statusCode ? ` HTTP ${statusCode}` : ''}`, err);
  }

  // Specific semantic matches take precedence over generic HTTP status fallbacks
  if (
    lower.includes('email rate limit exceeded') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('rate limit')
  ) {
    return 'Batas pengiriman email sementara tercapai. Gunakan pembuatan akun via Admin/Edge Function.';
  }

  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials') ||
    lower.includes('wrong password') ||
    lower.includes('user not found')
  ) {
    return 'Username atau kata sandi salah.';
  }

  if (
    statusCode === 409 ||
    lower.includes('duplicate key') ||
    lower.includes('already registered') ||
    lower.includes('already been registered') ||
    lower.includes('already exists') ||
    lower.includes('profiles_username') ||
    lower.includes('username tersebut sudah digunakan') ||
    lower.includes('23505')
  ) {
    return 'Username tersebut sudah digunakan. Silakan pilih username lain.';
  }

  if (
    lower.includes('request_timeout') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted')
  ) {
    return 'Permintaan ke server terlalu lama (timeout). Periksa jaringan lalu coba lagi.';
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('econnreset')
  ) {
    if (context === 'create_user' || context === 'reset_password') {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const isNetlifyProd =
        origin === 'https://tickecting-wkho.netlify.app' ||
        origin === 'https://tickecting-7ir3.netlify.app';
      if (!isNetlifyProd && origin) {
        return `Permintaan ke Edge Function diblokir CORS atau jaringan dari alamat pratinjau (${origin}). Tambahkan origin ini ke secret ALLOWED_ORIGIN di Supabase Edge Functions atau coba dari https://tickecting-wkho.netlify.app.`;
      }
      return 'Gagal terhubung ke Edge Function Supabase (CORS atau jaringan). Periksa secret ALLOWED_ORIGIN (https://tickecting-wkho.netlify.app) dan koneksi internet lalu coba lagi.';
    }
    return 'Koneksi terputus atau diblokir jaringan. Periksa koneksi internet lalu coba lagi.';
  }

  if (lower.includes('email not confirmed')) {
    return 'Akun belum terkonfirmasi di server autentikasi. Minta Admin IT membuat ulang atau mengaktifkan akun via Edge Function.';
  }

  if (lower.includes('weak password') || lower.includes('password should be at least')) {
    return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
  }

  if (
    lower.includes('same password') ||
    lower.includes('new password should be different')
  ) {
    return 'Kata sandi baru tidak boleh sama dengan kata sandi sebelumnya.';
  }

  if (
    statusCode === 401 ||
    lower.includes('jwt expired') ||
    lower.includes('session not found') ||
    lower.includes('auth session missing') ||
    lower.includes('sesi pengguna tidak valid') ||
    lower.includes('autentikasi diperlukan')
  ) {
    return 'Sesi Anda telah berakhir atau tidak valid. Silakan keluar lalu masuk kembali.';
  }

  if (lower.includes('permission denied for table')) {
    return 'Hak akses database (GRANT untuk service_role) belum diberikan pada tabel terkait. Jalankan GRANT ALL pada tabel di Supabase SQL Editor lalu coba lagi.';
  }

  if (
    statusCode === 403 ||
    lower.includes('permission denied') ||
    lower.includes('42501') ||
    lower.includes('hanya admin it') ||
    lower.includes('forbidden')
  ) {
    return 'Akses ditolak. Hanya Admin IT aktif yang memiliki izin untuk tindakan ini.';
  }

  if (
    statusCode === 404 ||
    lower.includes('not_found') ||
    lower.includes('requested function was not found') ||
    lower.includes('function not found') ||
    lower.includes('edge function returned a non-2xx') ||
    lower.includes('failed to send a request to the edge function') ||
    lower.includes('relay error')
  ) {
    if (context === 'reset_password') {
      return 'Fungsi server "clever-action" tidak ditemukan (404). Pastikan Edge Function sudah di-deploy pada project Supabase ini.';
    }
    if (context === 'create_user') {
      return 'Fungsi server "clever-endpoint" tidak ditemukan (404). Pastikan Edge Function sudah di-deploy pada project Supabase ini.';
    }
    return 'Layanan server tidak ditemukan atau sedang tidak tersedia. Hubungi Admin IT.';
  }

  if (statusCode !== undefined && statusCode >= 500) {
    return 'Terjadi gangguan di server Supabase (500). Coba beberapa saat lagi atau periksa log Edge Function.';
  }

  if (lower.includes('could not find the') && lower.includes('column')) {
    return 'Kode Edge Function tidak sesuai kolom tabel profiles. Gunakan kolom id, email, username, full_name, division, phone, role_id, is_active, dan must_change_password sesuai template supabase/functions/admin-create-user/index.ts.';
  }

  if (statusCode === 400 && raw) {
    if (lower.includes('username wajib') || lower.includes('minimal 6') || lower.includes('nama lengkap') || lower.includes('target akun')) {
      return raw;
    }
  }

  if (context === 'login') {
    return 'Username atau kata sandi salah, atau server sedang bermasalah. Silakan coba lagi.';
  }
  if (context === 'create_user') {
    return 'Gagal membuat akun baru. Periksa kembali data yang dimasukkan lalu coba lagi.';
  }
  if (context === 'reset_password') {
    return 'Gagal mereset kata sandi akun. Periksa koneksi dan status Edge Function di Supabase.';
  }
  if (context === 'change_password') {
    return 'Gagal menyimpan kata sandi baru. Silakan coba lagi.';
  }
  if (context === 'delete_user') {
    return 'Gagal menghapus akun pengguna. Gunakan opsi Nonaktifkan jika akun masih terkait data tiket/aset.';
  }

  return 'Terjadi kendala saat memproses permintaan. Silakan coba lagi.';
}

/** Extracts error message string from a Supabase FunctionsHttpError JSON response body if present. */
export async function extractEdgeFunctionError(
  error: unknown,
  fallbackContext: AuthErrorContext
): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      try {
        const clone = ctx.clone();
        const json = (await clone.json()) as { error?: string; message?: string };
        const msg = json?.error || json?.message || '';
        return mapAuthErrorMessage(msg || `HTTP ${ctx.status}`, fallbackContext, ctx.status);
      } catch {
        return mapAuthErrorMessage(`HTTP ${ctx.status}`, fallbackContext, ctx.status);
      }
    }
  }
  return mapAuthErrorMessage(error, fallbackContext);
}
