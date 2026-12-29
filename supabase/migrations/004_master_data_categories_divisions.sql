-- ============================================================================
-- IT Ops Log — Migrasi 004: Master Data Dinamis (Kategori & Divisi) + RLS
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- Aman dijalankan berulang (idempotent) setelah migrasi 001, 002, & 003.
-- ============================================================================

-- 1. PERLUAS CHECK CONSTRAINT module PADA role_permissions
alter table public.role_permissions
  drop constraint if exists role_permissions_module_check;

alter table public.role_permissions
  add constraint role_permissions_module_check
  check (module in (
    'dashboard',
    'tickets',
    'quick_log',
    'assets',
    'scan_asset',
    'asset_reports',
    'master_data',
    'users',
    'roles',
    'settings'
  ));

-- 2. SEED PERMISSION DEFAULT UNTUK master_data & asset_reports
with r as (select id, slug from public.roles),
matrix (slug, module, can_view, can_create, can_edit, can_delete, can_export) as (
  values
    ('admin_it',   'asset_reports', true,  true,  true,  true,  true),
    ('admin_it',   'master_data',   true,  true,  true,  true,  true),
    ('technician', 'asset_reports', true,  false, false, false, true),
    ('technician', 'master_data',   false, false, false, false, false),
    ('supervisor', 'asset_reports', true,  false, false, false, true),
    ('supervisor', 'master_data',   false, false, false, false, false)
)
insert into public.role_permissions (role_id, module, can_view, can_create, can_edit, can_delete, can_export)
select r.id, m.module, m.can_view, m.can_create, m.can_edit, m.can_delete, m.can_export
from matrix m
join r on r.slug = m.slug
on conflict (role_id, module) do nothing;

-- 3. TABEL MASTER KATEGORI (categories)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  slug text unique not null,
  scope text not null default 'both' check (scope in ('ticket', 'asset', 'both')),
  color text not null default '#2563EB',
  icon text not null default 'Tag',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
before update on public.categories
for each row execute function public.handle_updated_at();

-- 4. TABEL MASTER DIVISI / LOKASI (divisions)
create table if not exists public.divisions (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  code text not null default '',
  description text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_divisions_updated_at on public.divisions;
create trigger trg_divisions_updated_at
before update on public.divisions
for each row execute function public.handle_updated_at();

-- 5. SEED KATEGORI & DIVISI DEFAULT (Indonesia)
insert into public.categories (name, slug, scope, color, icon, sort_order) values
  ('Printer',    'printer',    'both',   '#4F46E5', 'Printer',   1),
  ('PC',         'pc',         'asset',  '#2563EB', 'Monitor',   2),
  ('Laptop',     'laptop',     'asset',  '#0891B2', 'Laptop',    3),
  ('Jaringan',   'jaringan',   'both',   '#059669', 'Wifi',      4),
  ('Monitor',    'monitor',    'asset',  '#7C3AED', 'Tv',        5),
  ('Server',     'server',     'asset',  '#334155', 'Server',    6),
  ('Hardware',   'hardware',   'ticket', '#1D4ED8', 'Cpu',       7),
  ('Software',   'software',   'ticket', '#0284C7', 'AppWindow', 8),
  ('Akun/Akses', 'akun-akses', 'ticket', '#D97706', 'KeyRound',  9),
  ('Lainnya',    'lainnya',    'both',   '#64748B', 'Tag',      10)
on conflict (slug) do nothing;

insert into public.divisions (name, code, description, sort_order) values
  ('Finance',            'FIN', 'Bagian keuangan dan pembayaran',          1),
  ('Kasir',              'KSR', 'Loket transaksi dan kasir lantai 1',      2),
  ('Akunting',           'ACC', 'Pembukuan, pajak, dan audit internal',    3),
  ('Gudang',             'GDG', 'Inventaris stok dan distribusi barang',   4),
  ('HRD',                'HRD', 'Sumber daya manusia dan kepegawaian',     5),
  ('Operasional',        'OPS', 'Operasional umum kantor dan cabang',      6),
  ('Sales & Marketing',  'SLS', 'Tim penjualan, ruang meeting, promosi',   7),
  ('IT Operations',      'IT',  'Ruang server, helpdesk, dan cadangan IT', 8)
on conflict (name) do nothing;

-- 6. RELASI FK OPSIONAL (nullable agar kompatibel penuh dengan data lama)
alter table public.tickets
  add column if not exists category_id uuid references public.categories(id) on delete set null,
  add column if not exists division_id uuid references public.divisions(id) on delete set null;

alter table public.assets
  add column if not exists category_id uuid references public.categories(id) on delete set null,
  add column if not exists division_id uuid references public.divisions(id) on delete set null;

-- Longgarkan CHECK constraint teks category lama agar kategori kustom baru bisa disimpan
alter table public.tickets drop constraint if exists tickets_category_check;
alter table public.assets drop constraint if exists assets_category_check;

-- 7. HAK AKSES TABEL (anon ditolak; authenticated sesuai RLS)
revoke all on table public.categories, public.divisions from anon;
grant select, insert, update, delete on public.categories, public.divisions to authenticated;

alter table public.categories enable row level security;
alter table public.divisions enable row level security;

-- Policies: categories (semua user aktif baca; Admin IT kelola penuh)
drop policy if exists "categories_select_active" on public.categories;
create policy "categories_select_active" on public.categories
  for select to authenticated
  using (public.is_active_user());

drop policy if exists "categories_manage_admin" on public.categories;
create policy "categories_manage_admin" on public.categories
  for all to authenticated
  using (public.has_permission('master_data', 'edit') or public.is_admin())
  with check (public.has_permission('master_data', 'edit') or public.is_admin());

-- Policies: divisions (semua user aktif baca; Admin IT kelola penuh)
drop policy if exists "divisions_select_active" on public.divisions;
create policy "divisions_select_active" on public.divisions
  for select to authenticated
  using (public.is_active_user());

drop policy if exists "divisions_manage_admin" on public.divisions;
create policy "divisions_manage_admin" on public.divisions
  for all to authenticated
  using (public.has_permission('master_data', 'edit') or public.is_admin())
  with check (public.has_permission('master_data', 'edit') or public.is_admin());

-- 8. AKTIFKAN REALTIME PADA categories & divisions
alter table public.categories replica identity full;
alter table public.divisions replica identity full;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['categories', 'divisions'] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
