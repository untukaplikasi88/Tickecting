-- ============================================================================
-- IT Ops Log — Skrip Migrasi Supabase (PostgreSQL + RLS + Storage)
-- Jalankan seluruh skrip ini di Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. TABEL ROLES
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text not null default '',
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. TABEL ROLE PERMISSIONS
create table if not exists public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles(id) on delete cascade,
  module text not null check (module in ('dashboard', 'tickets', 'quick_log', 'users', 'roles', 'settings')),
  can_view boolean not null default false,
  can_create boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  can_export boolean not null default false,
  unique (role_id, module)
);

-- 3. TABEL PROFILES (terhubung ke auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null default '',
  division text not null default 'IT Operations',
  phone text not null default '',
  role_id uuid not null references public.roles(id),
  is_active boolean not null default true,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. TABEL TICKETS
create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_code text unique not null,
  title text not null,
  source text not null check (source in ('Telepon', 'WhatsApp', 'Walk-in', 'Email', 'Internal')),
  reporter_name text not null,
  reporter_division text not null default '',
  location_asset text not null default '',
  category text not null check (category in ('Hardware', 'Software', 'Jaringan', 'Printer', 'Akun/Akses', 'Lainnya')),
  priority text not null check (priority in ('Rendah', 'Sedang', 'Tinggi', 'Critical')),
  status text not null default 'Open' check (status in ('Open', 'In Progress', 'Resolved', 'Pending')),
  notes text not null default '',
  solution text not null default '',
  started_at timestamptz not null default now(),
  resolved_at timestamptz,
  pic_id uuid references public.profiles(id) on delete set null,
  pic_name text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tickets_created_at on public.tickets(created_at desc);
create index if not exists idx_tickets_status on public.tickets(status);
create index if not exists idx_tickets_category on public.tickets(category);
create index if not exists idx_tickets_pic_id on public.tickets(pic_id);

-- 5. TABEL TICKET HISTORY (audit trail perubahan)
create table if not exists public.ticket_history (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null default 'Sistem',
  action text not null,
  field_changed text,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create index if not exists idx_ticket_history_ticket_id on public.ticket_history(ticket_id, created_at desc);

-- 6. TABEL TICKET ATTACHMENTS (metadata bukti foto / screenshot WA)
create table if not exists public.ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  file_path text not null,
  public_url text not null default '',
  file_name text not null,
  attachment_type text not null check (attachment_type in ('Foto Masalah', 'Screenshot WA', 'Foto Setelah Perbaikan')),
  mime_type text not null,
  size_bytes integer not null default 0,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_ticket_attachments_ticket_id on public.ticket_attachments(ticket_id);

-- 7. FUNGSI TRIGGER updated_at
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.handle_updated_at();

drop trigger if exists trg_tickets_updated_at on public.tickets;
create trigger trg_tickets_updated_at
before update on public.tickets
for each row execute function public.handle_updated_at();

-- 8. SEED ROLE DEFAULT & MATRIKS PERMISSION
insert into public.roles (slug, name, description, is_system) values
  ('admin_it', 'Admin IT', 'Akses penuh ke seluruh menu termasuk Manajemen User, Hak Akses, Dashboard, dan Hapus Data.', true),
  ('technician', 'Teknisi / Staff IT', 'Dapat mencatat log cepat, unggah bukti foto/WA, update status tiket, dan melihat rekap.', true),
  ('supervisor', 'Supervisor / Viewer', 'Hanya melihat Dashboard, Daftar Tiket, bukti foto/screenshot, dan Ekspor Laporan (read-only).', true)
on conflict (slug) do nothing;

-- Helper seed permissions
with r as (select id, slug from public.roles),
matrix (slug, module, can_view, can_create, can_edit, can_delete, can_export) as (
  values
    -- Admin IT (full access)
    ('admin_it', 'dashboard', true,  true,  true,  true,  true),
    ('admin_it', 'tickets',   true,  true,  true,  true,  true),
    ('admin_it', 'quick_log', true,  true,  true,  true,  true),
    ('admin_it', 'users',     true,  true,  true,  true,  true),
    ('admin_it', 'roles',     true,  true,  true,  true,  true),
    ('admin_it', 'settings',  true,  true,  true,  true,  true),

    -- Teknisi / Staff IT
    ('technician', 'dashboard', true,  false, false, false, true),
    ('technician', 'tickets',   true,  true,  true,  false, true),
    ('technician', 'quick_log', true,  true,  true,  false, false),
    ('technician', 'users',     false, false, false, false, false),
    ('technician', 'roles',     false, false, false, false, false),
    ('technician', 'settings',  true,  false, false, false, false),

    -- Supervisor / Viewer (read-only + export)
    ('supervisor', 'dashboard', true,  false, false, false, true),
    ('supervisor', 'tickets',   true,  false, false, false, true),
    ('supervisor', 'quick_log', false, false, false, false, false),
    ('supervisor', 'users',     false, false, false, false, false),
    ('supervisor', 'roles',     false, false, false, false, false),
    ('supervisor', 'settings',  true,  false, false, false, false)
)
insert into public.role_permissions (role_id, module, can_view, can_create, can_edit, can_delete, can_export)
select r.id, m.module, m.can_view, m.can_create, m.can_edit, m.can_delete, m.can_export
from matrix m
join r on r.slug = m.slug
on conflict (role_id, module) do nothing;

-- 9. FUNGSI KEAMANAN RLS (SECURITY DEFINER agar bebas rekursi)
create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id = auth.uid()
      and p.is_active = true
      and r.slug = 'admin_it'
  );
$$;

create or replace function public.has_permission(target_module text, target_action text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.role_permissions rp on rp.role_id = p.role_id
    where p.id = auth.uid()
      and p.is_active = true
      and rp.module = target_module
      and case target_action
        when 'view' then rp.can_view
        when 'create' then rp.can_create
        when 'edit' then rp.can_edit
        when 'delete' then rp.can_delete
        when 'export' then rp.can_export
        else false
      end
  );
$$;

-- 10. TRIGGER OTOMATIS SAAT USER BARU REGISTER DI SUPABASE AUTH
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  assigned_role_id uuid;
  profile_count integer;
begin
  select count(*) into profile_count from public.profiles;

  -- User pertama otomatis mendapat role Admin IT; user berikutnya default Teknisi
  if profile_count = 0 then
    select id into assigned_role_id from public.roles where slug = 'admin_it' limit 1;
  else
    select id into assigned_role_id from public.roles where slug = 'technician' limit 1;
  end if;

  insert into public.profiles (id, email, full_name, division, role_id, is_active)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'division', 'IT Operations'),
    assigned_role_id,
    true
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- 11. HAK AKSES TABEL UNTUK ROLE authenticated (anon tetap tidak diberi akses)
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.roles,
  public.role_permissions,
  public.profiles,
  public.tickets,
  public.ticket_history,
  public.ticket_attachments
to authenticated;

-- 12. AKTIFKAN ROW LEVEL SECURITY (RLS)
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_history enable row level security;
alter table public.ticket_attachments enable row level security;

-- Policies: roles
drop policy if exists "roles_select_authenticated" on public.roles;
create policy "roles_select_authenticated" on public.roles
  for select to authenticated using (public.is_active_user());

drop policy if exists "roles_manage_admin" on public.roles;
create policy "roles_manage_admin" on public.roles
  for all to authenticated using (public.has_permission('roles', 'edit') or public.is_admin())
  with check (public.has_permission('roles', 'edit') or public.is_admin());

-- Policies: role_permissions
drop policy if exists "role_permissions_select_authenticated" on public.role_permissions;
create policy "role_permissions_select_authenticated" on public.role_permissions
  for select to authenticated using (public.is_active_user());

drop policy if exists "role_permissions_manage_admin" on public.role_permissions;
create policy "role_permissions_manage_admin" on public.role_permissions
  for all to authenticated using (public.has_permission('roles', 'edit') or public.is_admin())
  with check (public.has_permission('roles', 'edit') or public.is_admin());

-- Policies: profiles
drop policy if exists "profiles_select_active" on public.profiles;
create policy "profiles_select_active" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_active_user());

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.has_permission('users', 'edit') or public.is_admin())
  with check (
    (id = auth.uid() and role_id = (select p.role_id from public.profiles p where p.id = auth.uid()) and is_active = (select p.is_active from public.profiles p where p.id = auth.uid()))
    or public.has_permission('users', 'edit')
    or public.is_admin()
  );

drop policy if exists "profiles_insert_admin" on public.profiles;
create policy "profiles_insert_admin" on public.profiles
  for insert to authenticated
  with check (public.has_permission('users', 'create') or public.is_admin());

drop policy if exists "profiles_delete_admin" on public.profiles;
create policy "profiles_delete_admin" on public.profiles
  for delete to authenticated
  using (public.has_permission('users', 'delete') or public.is_admin());

-- Policies: tickets
drop policy if exists "tickets_select_perm" on public.tickets;
create policy "tickets_select_perm" on public.tickets
  for select to authenticated
  using (public.has_permission('tickets', 'view') or public.has_permission('dashboard', 'view'));

drop policy if exists "tickets_insert_perm" on public.tickets;
create policy "tickets_insert_perm" on public.tickets
  for insert to authenticated
  with check (public.has_permission('tickets', 'create') or public.has_permission('quick_log', 'create'));

drop policy if exists "tickets_update_perm" on public.tickets;
create policy "tickets_update_perm" on public.tickets
  for update to authenticated
  using (public.has_permission('tickets', 'edit'))
  with check (public.has_permission('tickets', 'edit'));

drop policy if exists "tickets_delete_perm" on public.tickets;
create policy "tickets_delete_perm" on public.tickets
  for delete to authenticated
  using (public.has_permission('tickets', 'delete') or public.is_admin());

-- Policies: ticket_history
drop policy if exists "ticket_history_select_perm" on public.ticket_history;
create policy "ticket_history_select_perm" on public.ticket_history
  for select to authenticated
  using (public.has_permission('tickets', 'view') or public.has_permission('dashboard', 'view'));

drop policy if exists "ticket_history_insert_perm" on public.ticket_history;
create policy "ticket_history_insert_perm" on public.ticket_history
  for insert to authenticated
  with check (
    public.has_permission('tickets', 'create')
    or public.has_permission('tickets', 'edit')
    or public.has_permission('quick_log', 'create')
  );

-- Policies: ticket_attachments
drop policy if exists "ticket_attachments_select_perm" on public.ticket_attachments;
create policy "ticket_attachments_select_perm" on public.ticket_attachments
  for select to authenticated
  using (public.has_permission('tickets', 'view') or public.has_permission('dashboard', 'view'));

drop policy if exists "ticket_attachments_insert_perm" on public.ticket_attachments;
create policy "ticket_attachments_insert_perm" on public.ticket_attachments
  for insert to authenticated
  with check (public.has_permission('tickets', 'create') or public.has_permission('tickets', 'edit') or public.has_permission('quick_log', 'create'));

drop policy if exists "ticket_attachments_delete_perm" on public.ticket_attachments;
create policy "ticket_attachments_delete_perm" on public.ticket_attachments
  for delete to authenticated
  using (public.has_permission('tickets', 'delete') or uploaded_by = auth.uid() or public.is_admin());

-- 12. STORAGE BUCKET: ticket-attachments (private + batas 10 MB + hanya gambar)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ticket-attachments',
  'ticket-attachments',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "storage_ticket_attachments_read" on storage.objects;
create policy "storage_ticket_attachments_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'ticket-attachments' and public.is_active_user());

drop policy if exists "storage_ticket_attachments_insert" on storage.objects;
create policy "storage_ticket_attachments_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'ticket-attachments'
    and (public.has_permission('quick_log', 'create') or public.has_permission('tickets', 'edit'))
  );

drop policy if exists "storage_ticket_attachments_delete" on storage.objects;
create policy "storage_ticket_attachments_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'ticket-attachments'
    and (public.has_permission('tickets', 'delete') or owner = auth.uid() or public.is_admin())
  );
