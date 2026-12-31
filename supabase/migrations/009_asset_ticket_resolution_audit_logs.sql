-- ============================================================================
-- IT Ops Log — Migrasi 009: Integrasi Aset-Tiket, Catatan Penyelesaian Wajib,
-- Log Audit Status Tiket & RPC Kartu QR Aman
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Aman dijalankan berulang (idempotent) setelah migrasi 001–008.
-- ============================================================================

-- 1. KOLOM BARU PADA tickets & ticket_history (idempotent)
alter table public.tickets
  add column if not exists asset_code text default '';

alter table public.tickets
  add column if not exists resolution_note text default '';

alter table public.ticket_history
  add column if not exists note text;

-- Backfill asset_code dari tabel assets bila asset_id sudah terhubung
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'assets'
  ) then
    update public.tickets t
       set asset_code = a.asset_code
      from public.assets a
     where t.asset_id = a.id
       and coalesce(btrim(t.asset_code), '') = '';
  end if;
end $$;

-- Backfill resolution_note dari solution yang sudah ada
update public.tickets
   set resolution_note = solution
 where coalesce(btrim(resolution_note), '') = ''
   and coalesce(btrim(solution), '') <> '';

create index if not exists idx_tickets_asset_code
  on public.tickets (lower(asset_code))
  where coalesce(btrim(asset_code), '') <> '';

-- 2. TABEL AUDIT STATUS TIKET: public.ticket_logs (terpisah & anti-manipulasi)
create table if not exists public.ticket_logs (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null default 'Sistem',
  from_status text,
  to_status text not null,
  resolution_note text,
  action text not null default 'Status diperbarui',
  created_at timestamptz not null default now()
);

create index if not exists idx_ticket_logs_ticket_created
  on public.ticket_logs (ticket_id, created_at desc);

alter table public.ticket_logs enable row level security;

drop policy if exists "ticket_logs_select_perm" on public.ticket_logs;
create policy "ticket_logs_select_perm" on public.ticket_logs
  for select to authenticated
  using (
    public.is_admin()
    or (
      (public.is_ticket_staff() or public.is_supervisor())
      and (public.has_permission('tickets', 'view') or public.has_permission('dashboard', 'view'))
    )
    or (
      public.is_regular_user()
      and exists (
        select 1 from public.tickets t
        where t.id = ticket_logs.ticket_id
          and t.created_by = auth.uid()
      )
    )
  );

-- Tidak ada policy INSERT/UPDATE/DELETE langsung untuk authenticated pada ticket_logs;
-- penulisan dilakukan otomatis oleh trigger SECURITY DEFINER di bawah ini.

-- 3. PERBARUI TRIGGER VALIDASI & KEAMANAN tickets (tambahkan wajib catatan penyelesaian saat Resolved)
create or replace function public.enforce_ticket_security_and_validation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resolution text;
begin
  -- Sanitasi whitespace pada field teks utama
  new.title := btrim(coalesce(new.title, ''));
  new.reporter_name := btrim(coalesce(new.reporter_name, ''));
  new.category := btrim(coalesce(new.category, ''));
  new.reporter_division := btrim(coalesce(new.reporter_division, ''));
  new.location_asset := btrim(coalesce(new.location_asset, ''));
  new.asset_code := btrim(coalesce(new.asset_code, ''));
  new.notes := btrim(coalesce(new.notes, ''));
  new.solution := btrim(coalesce(new.solution, ''));
  new.resolution_note := btrim(coalesce(new.resolution_note, ''));

  -- Sinkronisasi solution <-> resolution_note
  v_resolution := case
    when new.resolution_note <> '' then new.resolution_note
    else new.solution
  end;
  new.resolution_note := v_resolution;
  new.solution := v_resolution;

  -- Isi asset_code otomatis dari assets bila asset_id dipilih
  if new.asset_id is not null and new.asset_code = '' then
    select a.asset_code into new.asset_code
      from public.assets a
     where a.id = new.asset_id
     limit 1;
    new.asset_code := coalesce(btrim(new.asset_code), '');
  end if;

  if char_length(new.title) < 3 then
    raise exception 'Judul tiket minimal 3 karakter dan tidak boleh kosong.';
  end if;
  if char_length(new.reporter_name) < 2 then
    raise exception 'Nama pelapor minimal 2 karakter dan tidak boleh kosong.';
  end if;
  if char_length(new.category) < 1 then
    raise exception 'Kategori tiket wajib dipilih.';
  end if;
  if new.resolved_at is not null and new.started_at is not null and new.resolved_at < new.started_at then
    raise exception 'Waktu selesai tidak boleh lebih awal dari waktu mulai.';
  end if;

  -- Jika dipanggil oleh user terautentikasi (bukan SQL Editor / service role)
  if auth.uid() is not null then
    -- Supervisor / Viewer bersifat read-only pada tiket
    if public.is_supervisor() then
      raise exception 'Role Supervisor / Viewer hanya memiliki akses baca pada tiket.';
    end if;

    -- Semua role di luar Admin IT & Teknisi / Staff IT:
    -- 1. Tiket baru wajib berstatus Open tanpa PIC/solusi/resolved_at
    -- 2. Update hanya boleh oleh pemilik saat status masih Open (status terkunci)
    if not public.is_ticket_staff() then
      if tg_op = 'INSERT' then
        new.created_by := auth.uid();
        new.status := 'Open';
        new.resolved_at := null;
        new.solution := '';
        new.resolution_note := '';
        new.pic_id := null;
        new.pic_name := '';
      elsif tg_op = 'UPDATE' then
        if old.created_by is distinct from auth.uid() then
          raise exception 'Anda hanya dapat mengubah tiket milik Anda sendiri.';
        end if;
        if old.status is distinct from 'Open' then
          raise exception 'Tiket sudah diproses oleh Tim IT (status %). Isi tiket tidak dapat diubah lagi.', old.status;
        end if;
        if new.created_by is distinct from old.created_by then
          raise exception 'Pemilik tiket tidak dapat diubah.';
        end if;
        if new.status is distinct from 'Open' then
          raise exception 'Hanya Admin IT dan Teknisi / Staff IT yang diizinkan mengubah status tiket.';
        end if;
        if new.resolved_at is distinct from old.resolved_at
           or new.solution is distinct from old.solution
           or new.resolution_note is distinct from old.resolution_note
           or new.pic_id is distinct from old.pic_id
           or new.pic_name is distinct from old.pic_name then
          raise exception 'Role Anda tidak diizinkan mengubah PIC, solusi, atau waktu selesai tiket.';
        end if;
      end if;
    else
      -- Wajib isi Catatan Penyelesaian saat Tim IT mengubah/menandai tiket Resolved
      if new.status = 'Resolved' and (tg_op = 'INSERT' or old.status is distinct from 'Resolved') then
        if char_length(v_resolution) < 1 then
          raise exception 'Catatan penyelesaian / tindakan yang dilakukan wajib diisi sebelum menandai tiket Resolved.';
        end if;
        if new.resolved_at is null then
          new.resolved_at := now();
        end if;
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_ticket_security on public.tickets;
create trigger trg_enforce_ticket_security
before insert or update on public.tickets
for each row execute function public.enforce_ticket_security_and_validation();

-- 4. TRIGGER AUDIT OTOMATIS SETIAP STATUS TIKET BERUBAH
create or replace function public.log_ticket_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
begin
  if auth.uid() is not null then
    select p.full_name into v_actor_name
      from public.profiles p
     where p.id = auth.uid()
     limit 1;
  end if;
  v_actor_name := coalesce(nullif(btrim(v_actor_name), ''), 'Sistem');

  if tg_op = 'INSERT' then
    insert into public.ticket_logs (
      ticket_id, actor_id, actor_name, from_status, to_status, resolution_note, action
    ) values (
      new.id,
      auth.uid(),
      v_actor_name,
      null,
      new.status,
      nullif(btrim(coalesce(new.resolution_note, new.solution, '')), ''),
      'Tiket dibuat'
    );
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
    insert into public.ticket_logs (
      ticket_id, actor_id, actor_name, from_status, to_status, resolution_note, action
    ) values (
      new.id,
      auth.uid(),
      v_actor_name,
      old.status,
      new.status,
      case
        when new.status = 'Resolved' then nullif(btrim(coalesce(new.resolution_note, new.solution, '')), '')
        else null
      end,
      format('Status berubah: %s → %s', old.status, new.status)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_log_ticket_status_change on public.tickets;
create trigger trg_log_ticket_status_change
after insert or update on public.tickets
for each row execute function public.log_ticket_status_change();

-- 5. RPC AMAN UNTUK KARTU QR ASET (/asset/:code) BAGI SEMUA USER TERAUTENTIKASI
-- Hanya mengembalikan 1 baris aset yang cocok kode/SN agar role "user" tetap
-- dapat menekan "Laporkan Masalah" tanpa membuka daftar penuh tabel assets.
create or replace function public.lookup_asset_qr_card(p_code text)
returns table (
  id uuid,
  asset_code text,
  name text,
  serial_number text,
  category text,
  division_location text,
  condition text,
  purchase_date date,
  warranty_until date,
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
    a.purchase_date,
    a.warranty_until,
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

-- 6. AKTIFKAN REALTIME UNTUK ticket_logs (idempotent)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'ticket_logs'
    ) then
      alter publication supabase_realtime add table public.ticket_logs;
    end if;
  end if;
end $$;
