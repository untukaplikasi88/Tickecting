// ============================================================================
// IT Ops Log — Supabase Edge Function: admin-reset-password
// Mereset kata sandi akun user langsung ke default (tanpa email recovery)
// dan menyetel must_change_password = true agar user wajib mengganti sandi
// saat login berikutnya.
//
// Deploy via Supabase CLI:
//   supabase functions deploy admin-reset-password
//
// Secrets opsional (Supabase Dashboard -> Project Settings -> Edge Functions):
//   - DEFAULT_RESET_PASSWORD=123456
//   - ALLOWED_ORIGIN=https://tickecting-7ir3.netlify.app
//
// Environment variables otomatis tersedia di runtime Supabase Edge Functions:
//   - SUPABASE_URL
//   - SUPABASE_ANON_KEY
//   - SUPABASE_SERVICE_ROLE_KEY  (HANYA di server Edge Function, JANGAN di frontend!)
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const envOrigins = (Deno.env.get('ALLOWED_ORIGIN') || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const ALLOWED_ORIGINS = Array.from(
  new Set([
    ...envOrigins,
    'https://tickecting-wkho.netlify.app',
    'https://tickecting-7ir3.netlify.app',
    'http://localhost:3000',
    'https://localhost',
    'capacitor://localhost',
  ])
);

const PREVIEW_ORIGIN_RE = /^https:\/\/ais-(dev|pre)-[a-z0-9-]+\.asia-southeast1\.run\.app$/;

function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  return ALLOWED_ORIGINS.includes(origin) || PREVIEW_ORIGIN_RE.test(origin);
}

function corsHeaders(req: Request): HeadersInit {
  const origin = req.headers.get('Origin') || '';
  const allowOrigin = isAllowedOrigin(origin) ? origin : ALLOWED_ORIGINS[0] || '';
  return {
    ...(allowOrigin ? { 'Access-Control-Allow-Origin': allowOrigin, Vary: 'Origin' } : {}),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Metode tidak diizinkan.' }), {
      status: 405,
      headers: corsHeaders(req),
    });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const defaultPassword = Deno.env.get('DEFAULT_RESET_PASSWORD') || '123456';
    const authHeader = req.headers.get('Authorization') ?? '';

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Konfigurasi server belum lengkap.' }), {
        status: 500,
        headers: corsHeaders(req),
      });
    }
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Autentikasi diperlukan.' }), {
        status: 401,
        headers: corsHeaders(req),
      });
    }

    // 1. Verifikasi caller adalah Admin IT aktif menggunakan token JWT caller
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userRes, error: authErr } = await callerClient.auth.getUser();
    if (authErr || !userRes.user) {
      return new Response(JSON.stringify({ error: 'Sesi pengguna tidak valid.' }), {
        status: 401,
        headers: corsHeaders(req),
      });
    }

    const { data: isAdmin } = await callerClient.rpc('is_admin');
    if (!isAdmin) {
      return new Response(
        JSON.stringify({ error: 'Hanya Admin IT aktif yang dapat mereset kata sandi akun.' }),
        { status: 403, headers: corsHeaders(req) }
      );
    }

    // 2. Validasi target user_id / userId
    const body = await req.json();
    const userId = String(body?.user_id ?? body?.userId ?? '').trim();
    if (!userId || userId.length < 10) {
      return new Response(JSON.stringify({ error: 'Target akun tidak valid.' }), {
        status: 400,
        headers: corsHeaders(req),
      });
    }

    // 3. Reset password langsung ke default via admin client (tanpa email)
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: resetErr } = await adminClient.auth.admin.updateUserById(userId, {
      password: defaultPassword,
    });

    if (resetErr) {
      console.error('[admin-reset-password] updateUserById', resetErr);
      return new Response(
        JSON.stringify({ error: 'Gagal mereset kata sandi akun di server autentikasi.' }),
        { status: 400, headers: corsHeaders(req) }
      );
    }

    const { data: updatedProfile, error: profErr } = await adminClient
      .from('profiles')
      .update({
        must_change_password: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select('id, username')
      .maybeSingle();

    if (profErr) {
      console.error('[admin-reset-password] profile flag', profErr);
    }

    // Best-effort Audit Log via service_role (tidak memblokir respon jika tabel belum dimigrasi)
    try {
      const { data: actorProf } = await adminClient
        .from('profiles')
        .select('full_name, username')
        .eq('id', userRes.user.id)
        .maybeSingle();
      await adminClient.from('audit_logs').insert({
        actor_id: userRes.user.id,
        actor_name: actorProf?.full_name || 'Admin IT',
        actor_username: actorProf?.username || userRes.user.email || 'admin',
        action: 'Reset Password',
        target: updatedProfile?.username ? `@${updatedProfile.username}` : userId,
        detail: 'Reset ke kata sandi default (must_change_password = true)',
      });
    } catch {
      // ignore if audit_logs migration 006 has not been run yet
    }

    return new Response(
      JSON.stringify({
        ok: true,
        user_id: userId,
        username: updatedProfile?.username ?? '',
        must_change_password: true,
        reset_at: new Date().toISOString(),
      }),
      { status: 200, headers: corsHeaders(req) }
    );
  } catch (err) {
    console.error('[admin-reset-password]', err);
    return new Response(
      JSON.stringify({ error: 'Terjadi gangguan pada server saat mereset kata sandi.' }),
      { status: 500, headers: corsHeaders(req) }
    );
  }
});
