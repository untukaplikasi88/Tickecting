-- ============================================================================
-- IT Ops Log — Migrasi 006: Tabel Pengaturan Aplikasi & Audit Log Admin
-- Menyimpan nama aplikasi terpusat (id = 'default') dan jejak audit aksi
-- sensitif Admin IT (buat user, reset password, ubah nama aplikasi, hapus data).
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query -> Run.
-- ============================================================================

-- 1. Tabel app_settings (singleton id = 'default')
create table if not exists public.app_settings (
  id text primary key default 'default',
  app_name text not null default 'IT Ops Log',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, app_name)
values ('default', 'IT Ops Log')
on conflict (id) do nothing;

alter table public.app_settings enable row level security;

drop policy if exists "app_settings_select_authenticated" on public.app_settings;
create policy "app_settings_select_authenticated"
  on public.app_settings
  for select
  to authenticated, anon
  using (true);

drop policy if exists "app_settings_admin_write" on public.app_settings;
create policy "app_settings_admin_write"
  on public.app_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 2. Tabel audit_logs (khusus Admin IT + service_role Edge Functions)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null default 'Sistem',
  actor_username text not null default 'system',
  action text not null,
  target text not null,
  detail text not null default ''
);

create index if not exists idx_audit_logs_created_at
  on public.audit_logs (created_at desc);

alter table public.audit_logs enable row level security;

drop policy if exists "audit_logs_admin_select" on public.audit_logs;
create policy "audit_logs_admin_select"
  on public.audit_logs
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "audit_logs_admin_insert" on public.audit_logs;
create policy "audit_logs_admin_insert"
  on public.audit_logs
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "audit_logs_admin_delete" on public.audit_logs;
create policy "audit_logs_admin_delete"
  on public.audit_logs
  for delete
  to authenticated
  using (public.is_admin());

-- Pastikan hak akses tabel eksplisit tersedia bagi service_role & authenticated
grant usage on schema public to anon, authenticated, service_role;
grant select on table public.app_settings to anon, authenticated;
grant insert, update, delete on table public.app_settings to authenticated;
grant all on table public.app_settings to service_role;

grant select, insert, delete on table public.audit_logs to authenticated;
grant all on table public.audit_logs to service_role;
