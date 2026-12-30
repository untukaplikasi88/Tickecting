// ============================================================================
// IT Ops Log — Supabase Edge Function: admin-create-user
// Membuat akun user berbasis Username (email internal <username>@ops.local)
// dengan email_confirm: true sehingga tidak memicu batas email Supabase.
//
// Deploy via Supabase CLI:
//   supabase functions deploy admin-create-user
//
// Optional Secrets (Supabase Dashboard -> Project Settings -> Edge Functions):
//   - ALLOWED_ORIGIN=https://tickecting-7ir3.netlify.app
//
// Environment variables otomatis tersedia di runtime Supabase Edge Functions:
//   - SUPABASE_URL
//   - SUPABASE_ANON_KEY
//   - SUPABASE_SERVICE_ROLE_KEY  (HANYA di server Edge Function, JANGAN di frontend!)
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const USERNAME_RE = /^[a-z0-9._]{3,32}$/;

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
        JSON.stringify({ error: 'Hanya Admin IT aktif yang dapat membuat akun baru.' }),
        { status: 403, headers: corsHeaders(req) }
      );
    }

    // 2. Validasi input berbasis username
    const body = await req.json();
    const rawUsername = String(body?.username ?? '').trim().toLowerCase();
    const username = rawUsername.replace(/\s+/g, '');
    const password = String(body?.password ?? '');
    const fullName = String(body?.full_name ?? '').trim();
    const division = String(body?.division ?? '').trim();
    const phone = String(body?.phone ?? '').trim();
    const roleId = String(body?.role_id ?? '').trim();
    const mustChangePassword = Boolean(body?.must_change_password ?? false);

    if (!USERNAME_RE.test(username)) {
      return new Response(
        JSON.stringify({
          error: 'Username wajib 3–32 karakter (hanya huruf kecil, angka, titik, atau underscore).',
        }),
        { status: 400, headers: corsHeaders(req) }
      );
    }
    if (password.length < 6) {
      return new Response(JSON.stringify({ error: 'Kata sandi awal minimal 6 karakter.' }), {
        status: 400,
        headers: corsHeaders(req),
      });
    }
    if (!fullName || !roleId) {
      return new Response(JSON.stringify({ error: 'Nama lengkap dan role wajib diisi.' }), {
        status: 400,
        headers: corsHeaders(req),
      });
    }

    // Petakan username ke email internal sintetis (tanpa wajib email asli)
    const internalEmail = `${username}@ops.local`;

    // 3. Buat user menggunakan admin client (hanya di server Edge Function)
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Cek keunikan username terlebih dahulu agar pesan error ramah
    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('username', username)
      .maybeSingle();

    if (existingProfile) {
      return new Response(
        JSON.stringify({ error: 'Username tersebut sudah digunakan. Silakan pilih username lain.' }),
        { status: 409, headers: corsHeaders(req) }
      );
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: {
        username,
        full_name: fullName,
        division,
        must_change_password: mustChangePassword,
      },
    });

    if (createErr || !created.user) {
      const rawMsg = createErr?.message || '';
      const isDup =
        rawMsg.toLowerCase().includes('already') ||
        rawMsg.toLowerCase().includes('duplicate');
      return new Response(
        JSON.stringify({
          error: isDup
            ? 'Username tersebut sudah digunakan. Silakan pilih username lain.'
            : rawMsg || 'Gagal membuat akun pengguna.',
        }),
        { status: isDup ? 409 : 400, headers: corsHeaders(req) }
      );
    }

    const { error: profileErr } = await adminClient.from('profiles').upsert({
      id: created.user.id,
      email: internalEmail,
      username,
      full_name: fullName,
      division,
      phone,
      role_id: roleId,
      is_active: true,
      must_change_password: mustChangePassword,
    });

    if (profileErr) {
      // Rollback auth user agar tidak meninggalkan akun yatim jika upsert profil gagal
      try {
        await adminClient.auth.admin.deleteUser(created.user.id);
      } catch (rollbackErr) {
        console.error('[admin-create-user] rollback deleteUser failed', rollbackErr);
      }
      const isDup = profileErr.code === '23505' || profileErr.message.toLowerCase().includes('duplicate');
      return new Response(
        JSON.stringify({
          error: isDup
            ? 'Username tersebut sudah digunakan. Silakan pilih username lain.'
            : profileErr.message,
        }),
        { status: isDup ? 409 : 400, headers: corsHeaders(req) }
      );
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
        action: 'Buat Akun User',
        target: `@${username}`,
        detail: `${fullName}${division ? ` · Divisi: ${division}` : ''}`,
      });
    } catch {
      // ignore if audit_logs migration 006 has not been run yet
    }

    return new Response(
      JSON.stringify({
        ok: true,
        id: created.user.id,
        username,
        email: internalEmail,
      }),
      { status: 201, headers: corsHeaders(req) }
    );
  } catch (err) {
    console.error('[admin-create-user]', err);
    return new Response(
      JSON.stringify({ error: 'Terjadi gangguan pada server saat membuat akun.' }),
      { status: 500, headers: corsHeaders(req) }
    );
  }
});
