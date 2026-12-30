-- ============================================================================
-- IT Ops Log — Migrasi 003: Supabase Realtime & Penguatan Keamanan RLS
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- Aman dijalankan berulang (idempotent) setelah migrasi 001 & 002.
-- ============================================================================

-- 1. CABUT AKSES ANONIM SECARA EKSPLISIT DARI SELURUH 8 TABEL
revoke all on table
  public.roles,
  public.role_permissions,
  public.profiles,
  public.tickets,
  public.ticket_history,
  public.ticket_attachments,
  public.assets,
  public.asset_history
from anon;

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table
  public.roles,
  public.role_permissions,
  public.profiles,
  public.tickets,
  public.ticket_history,
  public.ticket_attachments,
  public.assets,
  public.asset_history
to authenticated;
grant all on table
  public.roles,
  public.role_permissions,
  public.profiles,
  public.tickets,
  public.ticket_history,
  public.ticket_attachments,
  public.assets,
  public.asset_history
to service_role;

-- 2. PASTIKAN RLS AKTIF PADA SELURUH 8 TABEL
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_history enable row level security;
alter table public.ticket_attachments enable row level security;
alter table public.assets enable row level security;
alter table public.asset_history enable row level security;

-- 3. CEK KEBIJAKAN NONAKTIFKAN AKSES DELETE HISTORY (Audit Trail Immutability)
-- Hanya Admin IT yang dapat menghapus data tiket / aset; history tidak dapat diubah sembarangan.
drop policy if exists "ticket_history_no_update" on public.ticket_history;
drop policy if exists "ticket_history_delete_admin" on public.ticket_history;
create policy "ticket_history_delete_admin" on public.ticket_history
  for delete to authenticated
  using (public.is_admin());

drop policy if exists "asset_history_delete_admin" on public.asset_history;
create policy "asset_history_delete_admin" on public.asset_history
  for delete to authenticated
  using (public.is_admin());

-- 4. PASTIKAN DUA BUCKET STORAGE TETAP PRIVATE & TERBATAS GAMBAR <= 10 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('ticket-attachments', 'ticket-attachments', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('asset-photos',       'asset-photos',       false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 5. AKTIFKAN SUPABASE REALTIME (postgres_changes)
-- Perubahan di Web Netlify dan APK Android langsung tersinkron tanpa refresh halaman.
alter table public.tickets replica identity full;
alter table public.ticket_history replica identity full;
alter table public.ticket_attachments replica identity full;
alter table public.assets replica identity full;

do $$
declare
  tbl text;
  target_tables text[] := array[
    'tickets',
    'ticket_history',
    'ticket_attachments',
    'assets'
  ];
begin
  foreach tbl in array target_tables loop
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

-- 6. VERIFIKASI CEPAT (opsional — tampilkan daftar tabel di publikasi Realtime)
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
order by tablename;
