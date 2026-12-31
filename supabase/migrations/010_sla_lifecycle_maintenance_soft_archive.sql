-- ============================================================================
-- IT Ops Log — Migrasi 010: Standar Siklus Hidup Aset, Jadwal Maintenance,
-- Catatan Scan Offline, & Soft Delete / Arsip (Admin IT Only)
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Aman dijalankan berulang (idempotent) setelah migrasi 001–009.
-- ============================================================================

-- 1. SOFT DELETE / ARSIP PADA public.tickets (Admin IT saja yang dapat mengarsipkan)
alter table public.tickets
  add column if not exists is_archived boolean not null default false;

alter table public.tickets
  add column if not exists archived_at timestamptz;

alter table public.tickets
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_tickets_archived
  on public.tickets (is_archived, created_at desc);

-- 2. SIKLUS HIDUP, MAINTENANCE BERKALA & ARSIP PADA public.assets
alter table public.assets
  add column if not exists lifecycle_status text;

alter table public.assets
  add column if not exists maintenance_interval_days integer;

alter table public.assets
  add column if not exists last_maintenance_at date;

alter table public.assets
  add column if not exists next_maintenance_date date;

alter table public.assets
  add column if not exists maintenance_notes text default '';

alter table public.assets
  add column if not exists is_archived boolean not null default false;

alter table public.assets
  add column if not exists archived_at timestamptz;

alter table public.assets
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

-- Backfill lifecycle_status dari condition yang sudah ada
update public.assets
   set lifecycle_status = case condition
     when 'Baik' then 'Aktif'
     when 'Perlu Perbaikan' then 'Dalam Perbaikan'
     when 'Cadangan/Spare' then 'Cadangan/Spare'
     when 'Rusak Berat' then 'Rusak/Dihapuskan'
     when 'Retired' then 'Rusak/Dihapuskan'
     else 'Aktif'
   end
 where coalesce(btrim(lifecycle_status), '') = '';

create index if not exists idx_assets_archived_lifecycle
  on public.assets (is_archived, lifecycle_status);

create index if not exists idx_assets_next_maintenance
  on public.assets (next_maintenance_date)
  where next_maintenance_date is not null and is_archived = false;

-- Validasi check constraint lembut pada lifecycle_status (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'assets_lifecycle_status_check'
      and conrelid = 'public.assets'::regclass
  ) then
    alter table public.assets
      add constraint assets_lifecycle_status_check
      check (
        lifecycle_status is null
        or lifecycle_status in ('Aktif', 'Dalam Perbaikan', 'Cadangan/Spare', 'Rusak/Dihapuskan')
      );
  end if;
end $$;

-- Validasi check interval maintenance >= 0
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'assets_maintenance_interval_check'
      and conrelid = 'public.assets'::regclass
  ) then
    alter table public.assets
      add constraint assets_maintenance_interval_check
      check (maintenance_interval_days is null or maintenance_interval_days >= 0);
  end if;
end $$;

-- 3. CEGAH HARD DELETE ASET JIKA MASIH PUNYA RIWAYAT TIKET
create or replace function public.prevent_asset_hard_delete_with_tickets()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
begin
  select count(*) into v_count
    from public.tickets t
   where t.asset_id = old.id
      or (
        coalesce(btrim(old.asset_code), '') <> ''
        and lower(btrim(coalesce(t.asset_code, ''))) = lower(btrim(old.asset_code))
      );

  if v_count > 0 then
    raise exception
      'Aset % masih memiliki % riwayat tiket terkait dan tidak dapat dihapus permanen. Arsipkan atau ubah status menjadi Rusak/Dihapuskan.',
      old.asset_code,
      v_count;
  end if;

  return old;
end;
$$;

drop trigger if exists trg_prevent_asset_hard_delete_with_tickets on public.assets;
create trigger trg_prevent_asset_hard_delete_with_tickets
before delete on public.assets
for each row execute function public.prevent_asset_hard_delete_with_tickets();

-- 4. CATATAN SCAN / MAINTENANCE OFFLINE: public.asset_scan_notes
create table if not exists public.asset_scan_notes (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  asset_code text not null default '',
  note text not null,
  condition text,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null default 'Sistem',
  created_at timestamptz not null default now()
);

create index if not exists idx_asset_scan_notes_asset_created
  on public.asset_scan_notes (asset_id, created_at desc);

alter table public.asset_scan_notes enable row level security;

drop policy if exists "asset_scan_notes_select_staff" on public.asset_scan_notes;
create policy "asset_scan_notes_select_staff" on public.asset_scan_notes
  for select to authenticated
  using (
    public.is_admin()
    or public.is_ticket_staff()
    or public.is_supervisor()
    or public.has_permission('assets', 'view')
    or public.has_permission('scan_asset', 'view')
  );

drop policy if exists "asset_scan_notes_insert_staff" on public.asset_scan_notes;
create policy "asset_scan_notes_insert_staff" on public.asset_scan_notes
  for insert to authenticated
  with check (
    not public.is_supervisor()
    and (
      public.is_admin()
      or public.is_ticket_staff()
      or public.has_permission('assets', 'edit')
      or public.has_permission('scan_asset', 'edit')
    )
  );

drop policy if exists "asset_scan_notes_delete_admin" on public.asset_scan_notes;
create policy "asset_scan_notes_delete_admin" on public.asset_scan_notes
  for delete to authenticated
  using (public.is_admin());

-- 5. TRIGGER KEAMANAN ARSIP TICKETS (Hanya Admin IT boleh ubah is_archived)
create or replace function public.enforce_ticket_archive_admin_only()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' and coalesce(new.is_archived, false) = true and not public.is_admin() then
      raise exception 'Hanya Admin IT yang boleh mengarsipkan tiket.';
    elsif tg_op = 'UPDATE' and (
      new.is_archived is distinct from old.is_archived
      or new.archived_at is distinct from old.archived_at
      or new.archived_by is distinct from old.archived_by
    ) and not public.is_admin() then
      raise exception 'Hanya Admin IT yang boleh mengarsipkan atau memulihkan tiket.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_ticket_archive_admin_only on public.tickets;
create trigger trg_enforce_ticket_archive_admin_only
before insert or update on public.tickets
for each row execute function public.enforce_ticket_archive_admin_only();

-- 6. TRIGGER KEAMANAN ARSIP ASSETS (Hanya Admin IT boleh ubah is_archived)
create or replace function public.enforce_asset_archive_admin_only()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' and coalesce(new.is_archived, false) = true and not public.is_admin() then
      raise exception 'Hanya Admin IT yang boleh mengarsipkan aset.';
    elsif tg_op = 'UPDATE' and (
      new.is_archived is distinct from old.is_archived
      or new.archived_at is distinct from old.archived_at
      or new.archived_by is distinct from old.archived_by
    ) and not public.is_admin() then
      raise exception 'Hanya Admin IT yang boleh mengarsipkan atau memulihkan aset.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_asset_archive_admin_only on public.assets;
create trigger trg_enforce_asset_archive_admin_only
before insert or update on public.assets
for each row execute function public.enforce_asset_archive_admin_only();

-- 7. PERBARUI RPC lookup_asset_qr_card AGAR MENYERTAKAN INFO LIFECYCLE & MAINTENANCE
-- (Drop dulu karena signature return table bertambah kolom)
drop function if exists public.lookup_asset_qr_card(text);
create or replace function public.lookup_asset_qr_card(p_code text)
returns table (
  id uuid,
  asset_code text,
  name text,
  serial_number text,
  category text,
  division_location text,
  condition text,
  lifecycle_status text,
  purchase_date date,
  warranty_until date,
  maintenance_interval_days integer,
  last_maintenance_at date,
  next_maintenance_date date,
  maintenance_notes text,
  is_archived boolean,
  notes text,
  photo_path text,
  photo_url text,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    a.id,
    a.asset_code,
    a.name,
    a.serial_number,
    a.category,
    a.division_location,
    a.condition,
    a.lifecycle_status,
    a.purchase_date,
    a.warranty_until,
    a.maintenance_interval_days,
    a.last_maintenance_at,
    a.next_maintenance_date,
    a.maintenance_notes,
    a.is_archived,
    a.notes,
    a.photo_path,
    a.photo_url,
    a.updated_at
  from public.assets a
  where auth.uid() is not null
    and (
      lower(btrim(a.asset_code)) = lower(btrim(coalesce(p_code, '')))
      or (
        btrim(coalesce(a.serial_number, '')) <> ''
        and lower(btrim(a.serial_number)) = lower(btrim(coalesce(p_code, '')))
      )
      or a.id::text = btrim(coalesce(p_code, ''))
    )
  limit 1;
$$;

revoke all on function public.lookup_asset_qr_card(text) from public;
grant execute on function public.lookup_asset_qr_card(text) to authenticated;

-- 8. AKTIFKAN REALTIME UNTUK asset_scan_notes (idempotent)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'asset_scan_notes'
    ) then
      alter publication supabase_realtime add table public.asset_scan_notes;
    end if;
  end if;
end $$;
