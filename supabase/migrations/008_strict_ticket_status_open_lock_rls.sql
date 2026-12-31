-- ============================================================================
-- IT Ops Log — Migrasi 008: Pengetatan Status Tiket, Kunci Open-Only,
-- Read-Only Supervisor & Isolasi Role Non-IT (User, User / Karyawan, Aset, dll)
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Aman dijalankan berulang (idempotent) setelah migrasi 001–007.
-- ============================================================================

-- 1. FUNGSI HELPER ROLE TIKET (SECURITY DEFINER agar bebas rekursi RLS)

-- Hanya Admin IT & Teknisi / Staff IT yang boleh mengubah status tiket / Aksi Cepat
create or replace function public.is_ticket_staff()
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
      and lower(btrim(r.slug)) in ('admin_it', 'technician')
  );
$$;

revoke all on function public.is_ticket_staff() from public;
grant execute on function public.is_ticket_staff() to authenticated;

-- Supervisor / Viewer: akses baca seluruh tiket, tidak bisa ubah status/edit/hapus
create or replace function public.is_supervisor()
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
      and lower(btrim(r.slug)) = 'supervisor'
  );
$$;

revoke all on function public.is_supervisor() from public;
grant execute on function public.is_supervisor() to authenticated;

-- Semua role di luar (admin_it, technician, supervisor) diperlakukan sebagai
-- role non-IT terbatas pada modul tiket (User, User / Karyawan, Aset, custom role)
create or replace function public.is_regular_user()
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
      and lower(btrim(r.slug)) not in ('admin_it', 'technician', 'supervisor')
  );
$$;

revoke all on function public.is_regular_user() from public;
grant execute on function public.is_regular_user() to authenticated;

-- 2. TRIGGER INSERT & UPDATE: KUNCI STATUS OPEN-ONLY & BLOKIR ESKALASI ROLE
create or replace function public.enforce_ticket_security_and_validation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Sanitasi whitespace pada field teks utama
  new.title := btrim(coalesce(new.title, ''));
  new.reporter_name := btrim(coalesce(new.reporter_name, ''));
  new.category := btrim(coalesce(new.category, ''));
  new.reporter_division := btrim(coalesce(new.reporter_division, ''));
  new.location_asset := btrim(coalesce(new.location_asset, ''));
  new.notes := btrim(coalesce(new.notes, ''));
  new.solution := btrim(coalesce(new.solution, ''));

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
           or new.pic_id is distinct from old.pic_id
           or new.pic_name is distinct from old.pic_name then
          raise exception 'Role Anda tidak diizinkan mengubah PIC, solusi, atau waktu selesai tiket.';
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

-- 3. TRIGGER DELETE: CEGAH DELETE OLEH SUPERVISOR ATAU NON-IT SAAT STATUS != OPEN
create or replace function public.enforce_ticket_delete_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if public.is_supervisor() then
      raise exception 'Role Supervisor / Viewer hanya memiliki akses baca dan tidak dapat menghapus tiket.';
    end if;

    if not public.is_ticket_staff() then
      if old.created_by is distinct from auth.uid() then
        raise exception 'Anda hanya dapat menghapus atau membatalkan tiket milik Anda sendiri.';
      end if;
      if old.status is distinct from 'Open' then
        raise exception 'Tiket sudah berstatus % dan tidak dapat dibatalkan atau dihapus lagi.', old.status;
      end if;
    end if;
  end if;

  return old;
end;
$$;

drop trigger if exists trg_enforce_ticket_delete_lock on public.tickets;
create trigger trg_enforce_ticket_delete_lock
before delete on public.tickets
for each row execute function public.enforce_ticket_delete_lock();

-- 4. PERBARUI RLS POLICIES PADA tickets
drop policy if exists "tickets_select_perm" on public.tickets;
create policy "tickets_select_perm" on public.tickets
  for select to authenticated
  using (
    public.is_admin()
    or (
      public.is_ticket_staff()
      and (public.has_permission('tickets', 'view') or public.has_permission('dashboard', 'view'))
    )
    or (
      public.is_supervisor()
      and (public.has_permission('tickets', 'view') or public.has_permission('dashboard', 'view'))
    )
    or (
      public.is_regular_user()
      and created_by = auth.uid()
    )
  );

drop policy if exists "tickets_insert_perm" on public.tickets;
create policy "tickets_insert_perm" on public.tickets
  for insert to authenticated
  with check (
    public.is_admin()
    or (
      public.is_ticket_staff()
      and (public.has_permission('tickets', 'create') or public.has_permission('quick_log', 'create'))
    )
    or (
      public.is_regular_user()
      and (public.has_permission('tickets', 'create') or public.has_permission('quick_log', 'create'))
      and created_by = auth.uid()
      and status = 'Open'
      and resolved_at is null
    )
  );

drop policy if exists "tickets_update_perm" on public.tickets;
create policy "tickets_update_perm" on public.tickets
  for update to authenticated
  using (
    public.is_admin()
    or (
      public.is_ticket_staff()
      and public.has_permission('tickets', 'edit')
    )
    or (
      public.is_regular_user()
      and public.has_permission('tickets', 'edit')
      and created_by = auth.uid()
      and status = 'Open'
    )
  )
  with check (
    public.is_admin()
    or (
      public.is_ticket_staff()
      and public.has_permission('tickets', 'edit')
    )
    or (
      public.is_regular_user()
      and public.has_permission('tickets', 'edit')
      and created_by = auth.uid()
      and status = 'Open'
      and resolved_at is null
    )
  );

drop policy if exists "tickets_delete_perm" on public.tickets;
create policy "tickets_delete_perm" on public.tickets
  for delete to authenticated
  using (
    public.is_admin()
    or (
      public.is_ticket_staff()
      and public.has_permission('tickets', 'delete')
    )
    or (
      public.is_regular_user()
      and public.has_permission('tickets', 'delete')
      and created_by = auth.uid()
      and status = 'Open'
    )
  );

-- 5. PERBARUI RLS POLICIES PADA ticket_history & ticket_attachments (OPEN-ONLY & SUPERVISOR READ-ONLY)
drop policy if exists "ticket_history_select_perm" on public.ticket_history;
create policy "ticket_history_select_perm" on public.ticket_history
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
        where t.id = ticket_history.ticket_id
          and t.created_by = auth.uid()
      )
    )
  );

drop policy if exists "ticket_history_insert_perm" on public.ticket_history;
create policy "ticket_history_insert_perm" on public.ticket_history
  for insert to authenticated
  with check (
    public.is_admin()
    or (
      public.is_ticket_staff()
      and (
        public.has_permission('tickets', 'create')
        or public.has_permission('tickets', 'edit')
        or public.has_permission('quick_log', 'create')
      )
    )
    or (
      public.is_regular_user()
      and exists (
        select 1 from public.tickets t
        where t.id = ticket_history.ticket_id
          and t.created_by = auth.uid()
          and t.status = 'Open'
      )
    )
  );

drop policy if exists "ticket_attachments_select_perm" on public.ticket_attachments;
create policy "ticket_attachments_select_perm" on public.ticket_attachments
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
        where t.id = ticket_attachments.ticket_id
          and t.created_by = auth.uid()
      )
    )
  );

drop policy if exists "ticket_attachments_insert_perm" on public.ticket_attachments;
create policy "ticket_attachments_insert_perm" on public.ticket_attachments
  for insert to authenticated
  with check (
    public.is_admin()
    or (
      public.is_ticket_staff()
      and (public.has_permission('quick_log', 'create') or public.has_permission('tickets', 'edit'))
    )
    or (
      public.is_regular_user()
      and exists (
        select 1 from public.tickets t
        where t.id = ticket_attachments.ticket_id
          and t.created_by = auth.uid()
          and t.status = 'Open'
      )
    )
  );

drop policy if exists "ticket_attachments_delete_perm" on public.ticket_attachments;
create policy "ticket_attachments_delete_perm" on public.ticket_attachments
  for delete to authenticated
  using (
    public.is_admin()
    or (
      public.is_ticket_staff()
      and (public.has_permission('tickets', 'delete') or public.has_permission('tickets', 'edit'))
    )
    or (
      public.is_regular_user()
      and exists (
        select 1 from public.tickets t
        where t.id = ticket_attachments.ticket_id
          and t.created_by = auth.uid()
          and t.status = 'Open'
      )
    )
  );
