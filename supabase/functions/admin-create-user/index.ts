// ============================================================================
// IT Ops Log — Supabase Edge Function: admin-create-user
// Deploy via Supabase CLI:
//   supabase functions deploy admin-create-user
//
// Environment variables otomatis tersedia di runtime Supabase Edge Functions:
//   - SUPABASE_URL
//   - SUPABASE_ANON_KEY
//   - SUPABASE_SERVICE_ROLE_KEY  (HANYA di server Edge Function, JANGAN di frontend!)
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  Deno.env.get('ALLOWED_ORIGIN') || '',
  'http://localhost:3000',
  'https://localhost',
  'capacitor://localhost',
].filter(Boolean);

function corsHeaders(req: Request): HeadersInit {
  const origin = req.headers.get('Origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] || '';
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

    // 2. Validasi input
    const body = await req.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    const fullName = String(body?.full_name ?? '').trim();
    const division = String(body?.division ?? 'IT Operations').trim();
    const phone = String(body?.phone ?? '').trim();
    const roleId = String(body?.role_id ?? '').trim();

    if (!email || !email.includes('@')) {
      return new Response(JSON.stringify({ error: 'Format email tidak valid.' }), {
        status: 400,
        headers: corsHeaders(req),
      });
    }
    if (password.length < 8) {
      return new Response(JSON.stringify({ error: 'Kata sandi minimal 8 karakter.' }), {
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

    // 3. Buat user menggunakan admin client (hanya di server Edge Function)
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, division },
    });

    if (createErr || !created.user) {
      return new Response(
        JSON.stringify({ error: createErr?.message || 'Gagal membuat user di Auth.' }),
        { status: 400, headers: corsHeaders(req) }
      );
    }

    const { error: profileErr } = await adminClient.from('profiles').upsert({
      id: created.user.id,
      email,
      full_name: fullName,
      division,
      phone,
      role_id: roleId,
      is_active: true,
    });

    if (profileErr) {
      return new Response(JSON.stringify({ error: profileErr.message }), {
        status: 400,
        headers: corsHeaders(req),
      });
    }

    return new Response(
      JSON.stringify({ ok: true, id: created.user.id, email }),
      { status: 201, headers: corsHeaders(req) }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan server.';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: corsHeaders(req),
    });
  }
});
