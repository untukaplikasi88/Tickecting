-- ============================================================================
-- IT Ops Log — Migrasi 002: Modul Manajemen Aset & Scan Aset (QR/Barcode)
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- Aman dijalankan berulang (idempotent) setelah migrasi 001.
-- ============================================================================

-- 1. PERLUAS CHECK CONSTRAINT module PADA role_permissions
alter table public.role_permissions
  drop constraint if exists role_permissions_module_check;

alter table public.role_permissions
  add constraint role_permissions_module_check
  check (module in ('dashboard', 'tickets', 'quick_log', 'assets', 'scan_asset', 'users', 'roles', 'settings'));

-- 2. SEED PERMISSION DEFAULT UNTUK MODUL assets & scan_asset
with r as (select id, slug from public.roles),
matrix (slug, module, can_view, can_create, can_edit, can_delete, can_export) as (
  values
    ('admin_it',   'assets',     true, true,  true,  true,  true),
    ('admin_it',   'scan_asset', true, true,  true,  true,  true),
    ('technician', 'assets',     true, true,  true,  false, true),
    ('technician', 'scan_asset', true, true,  true,  false, false),
    ('supervisor', 'assets',     true, false, false, false, true),
    ('supervisor', 'scan_asset', true, false, false, false, false)
)
insert into public.role_permissions (role_id, module, can_view, can_create, can_edit, can_delete, can_export)
select r.id, m.module, m.can_view, m.can_create, m.can_edit, m.can_delete, m.can_export
from matrix m
join r on r.slug = m.slug
on conflict (role_id, module) do nothing;

-- 3. TABEL MASTER ASET (assets)
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  asset_code text unique not null,
  name text not null,
  serial_number text not null default '',
  category text not null check (category in ('Printer', 'PC', 'Laptop', 'Jaringan', 'Monitor', 'Server', 'Lainnya')),
  division_location text not null default '',
  condition text not null default 'Baik' check (condition in ('Baik', 'Perlu Perbaikan', 'Rusak Berat', 'Cadangan/Spare', 'Retired')),
  purchase_date date,
  warranty_until date,
  notes text not null default '',
  photo_path text not null default '',
  photo_url text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assets_code on public.assets(asset_code);
create index if not exists idx_assets_category on public.assets(category);
create index if not exists idx_assets_condition on public.assets(condition);

drop trigger if exists trg_assets_updated_at on public.assets;
create trigger trg_assets_updated_at
before update on public.assets
for each row execute function public.handle_updated_at();

-- 4. TABEL RIWAYAT ASET (asset_history)
create table if not exists public.asset_history (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null default 'Sistem',
  action text not null,
  field_changed text,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create index if not exists idx_asset_history_asset_id on public.asset_history(asset_id, created_at desc);

-- 5. HUBUNGKAN tickets -> assets (asset_id opsional)
alter table public.tickets
  add column if not exists asset_id uuid references public.assets(id) on delete set null;

create index if not exists idx_tickets_asset_id on public.tickets(asset_id);

-- 6. GRANT AKSES HANYA UNTUK authenticated (anon tetap ditolak)
grant select, insert, update, delete on public.assets, public.asset_history to authenticated;

-- 7. AKTIFKAN RLS & KEBIJAKAN
alter table public.assets enable row level security;
alter table public.asset_history enable row level security;

drop policy if exists "assets_select_perm" on public.assets;
create policy "assets_select_perm" on public.assets
  for select to authenticated
  using (
    public.has_permission('assets', 'view')
    or public.has_permission('scan_asset', 'view')
    or public.has_permission('tickets', 'view')
  );

drop policy if exists "assets_insert_perm" on public.assets;
create policy "assets_insert_perm" on public.assets
  for insert to authenticated
  with check (public.has_permission('assets', 'create') or public.is_admin());

drop policy if exists "assets_update_perm" on public.assets;
create policy "assets_update_perm" on public.assets
  for update to authenticated
  using (public.has_permission('assets', 'edit') or public.has_permission('scan_asset', 'edit') or public.is_admin())
  with check (public.has_permission('assets', 'edit') or public.has_permission('scan_asset', 'edit') or public.is_admin());

drop policy if exists "assets_delete_perm" on public.assets;
create policy "assets_delete_perm" on public.assets
  for delete to authenticated
  using (public.has_permission('assets', 'delete') or public.is_admin());

drop policy if exists "asset_history_select_perm" on public.asset_history;
create policy "asset_history_select_perm" on public.asset_history
  for select to authenticated
  using (
    public.has_permission('assets', 'view')
    or public.has_permission('scan_asset', 'view')
    or public.has_permission('tickets', 'view')
  );

drop policy if exists "asset_history_insert_perm" on public.asset_history;
create policy "asset_history_insert_perm" on public.asset_history
  for insert to authenticated
  with check (
    public.has_permission('assets', 'create')
    or public.has_permission('assets', 'edit')
    or public.has_permission('scan_asset', 'edit')
    or public.is_admin()
  );

-- 8. STORAGE BUCKET: asset-photos (private + maks 10 MB + JPG/PNG/WebP)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'asset-photos',
  'asset-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "storage_asset_photos_read" on storage.objects;
create policy "storage_asset_photos_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'asset-photos' and public.is_active_user());

drop policy if exists "storage_asset_photos_insert" on storage.objects;
create policy "storage_asset_photos_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'asset-photos'
    and (public.has_permission('assets', 'create') or public.has_permission('assets', 'edit') or public.is_admin())
  );

drop policy if exists "storage_asset_photos_delete" on storage.objects;
create policy "storage_asset_photos_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'asset-photos'
    and (public.has_permission('assets', 'delete') or owner = auth.uid() or public.is_admin())
  );
