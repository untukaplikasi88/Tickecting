-- ============================================================================
-- IT Ops Log — Migrasi 007: RBAC Ketat (Jadwal Dinas + Role "user"),
-- Kepemilikan Tiket & Validasi Server-Side (RLS + Trigger + Constraint)
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Aman dijalankan berulang (idempotent) setelah migrasi 001–006.
-- ============================================================================

-- 1. PERLUAS CHECK CONSTRAINT module PADA role_permissions (tambah shift_schedule)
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
    'shift_schedule',
    'settings'
  ));

-- 2. SEED ROLE "user" (User / Karyawan)
insert into public.roles (slug, name, description, is_system) values
  (
    'user',
    'User / Karyawan',
    'Dapat membuat, mengedit, dan menghapus/membatalkan tiket miliknya sendiri. Tidak dapat mengubah status penanganan atau mengakses menu admin/IT.',
    true
  )
on conflict (slug) do nothing;

-- 3. SEED PERMISSION DEFAULT UNTUK shift_schedule & ROLE user
with r as (select id, slug from public.roles),
matrix (slug, module, can_view, can_create, can_edit, can_delete, can_export) as (
  values
    -- Jadwal Dinas default (Admin penuh, Teknisi & Supervisor lihat/ekspor, User tidak ada akses)
    ('admin_it',   'shift_schedule', true,  true,  true,  true,  true),
    ('technician', 'shift_schedule', true,  false, false, false, true),
    ('supervisor', 'shift_schedule', true,  false, false, false, true),
    ('user',       'shift_schedule', false, false, false, false, false),

    -- Matriks ketat untuk role "user" (hanya ticketing mandiri)
    ('user', 'dashboard',     false, false, false, false, false),
    ('user', 'tickets',       true,  true,  true,  true,  false),
    ('user', 'quick_log',     true,  true,  false, false, false),
    ('user', 'assets',        false, false, false, false, false),
    ('user', 'scan_asset',    false, false, false, false, false),
    ('user', 'asset_reports', false, false, false, false, false),
    ('user', 'master_data',   false, false, false, false, false),
    ('user', 'users',         false, false, false, false, false),
    ('user', 'roles',         false, false, false, false, false),
    ('user', 'settings',      false, false, false, false, false)
)
insert into public.role_permissions (role_id, module, can_view, can_create, can_edit, can_delete, can_export)
select r.id, m.module, m.can_view, m.can_create, m.can_edit, m.can_delete, m.can_export
from matrix m
join r on r.slug = m.slug
on conflict (role_id, module) do nothing;

-- Pastikan role custom selain admin_it/technician/supervisor tidak mendapat akses shift_schedule secara otomatis
insert into public.role_permissions (role_id, module, can_view, can_create, can_edit, can_delete, can_export)
select r.id, 'shift_schedule', false, false, false, false, false
from public.roles r
where r.slug not in ('admin_it', 'technician', 'supervisor')
on conflict (role_id, module) do nothing;

-- 4. FUNGSI HELPER ROLE "user" (SECURITY DEFINER agar bebas rekursi RLS)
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
      and lower(r.slug) not in ('admin_it', 'technician', 'supervisor')
      and (
        lower(r.slug) = 'user'
        or lower(r.slug) like 'user_%'
        or lower(btrim(r.name)) = 'user'
      )
  );
$$;

revoke all on function public.is_regular_user() from public;
grant execute on function public.is_regular_user() to authenticated;

-- 5. RPC AMAN: GENERATE KODE TIKET BERURUTAN TANPA MEMBOCORKAN TIKET USER LAIN
create or replace function public.next_ticket_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  cur_year text := to_char(now(), 'YYYY');
  max_num integer := 100;
  found_max integer;
begin
  if not public.is_active_user() then
    raise exception 'Akses ditolak.';
  end if;

  select max(
    case
      when ticket_code ~ ('^IT-' || cur_year || '-[0-9]+$')
        then substring(ticket_code from '[0-9]+$')::integer
      else 100
    end
  )
  into found_max
  from public.tickets;

  max_num := greatest(coalesce(found_max, 100), 100) + 1;
  return 'IT-' || cur_year || '-' || lpad(max_num::text, 4, '0');
end;
$$;

revoke all on function public.next_ticket_code() from public, anon;
grant execute on function public.next_ticket_code() to authenticated;

-- 6. CHECK CONSTRAINTS VALIDASI INPUT TIKET (NOT VALID agar aman untuk data lama)
alter table public.tickets
  drop constraint if exists tickets_title_not_blank_check,
  drop constraint if exists tickets_reporter_not_blank_check,
  drop constraint if exists tickets_category_not_blank_check,
  drop constraint if exists tickets_text_length_check;

alter table public.tickets
  add constraint tickets_title_not_blank_check
    check (char_length(btrim(title)) >= 3) not valid,
  add constraint tickets_reporter_not_blank_check
    check (char_length(btrim(reporter_name)) >= 2) not valid,
  add constraint tickets_category_not_blank_check
    check (char_length(btrim(category)) >= 1) not valid,
  add constraint tickets_text_length_check
    check (
      char_length(title) <= 160
      and char_length(reporter_name) <= 100
      and char_length(coalesce(reporter_division, '')) <= 80
      and char_length(coalesce(location_asset, '')) <= 160
      and char_length(category) <= 60
      and char_length(coalesce(notes, '')) <= 2000
      and char_length(coalesce(solution, '')) <= 2000
    ) not valid;

-- 7. TRIGGER INTEGRITAS: CEGAH ROLE "user" UBAH STATUS KE IN PROGRESS/RESOLVED,
--    UBAH SOLUSI/PIC, ATAU REASSIGN created_by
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

  if auth.uid() is not null and public.is_regular_user() then
    if tg_op = 'INSERT' then
      new.created_by := auth.uid();
      if new.status not in ('Open', 'Pending') then
        new.status := 'Open';
      end if;
      new.resolved_at := null;
      new.solution := '';
      new.pic_id := null;
      new.pic_name := '';
    elsif tg_op = 'UPDATE' then
      if old.created_by is distinct from auth.uid() then
        raise exception 'Anda hanya dapat mengubah tiket milik Anda sendiri.';
      end if;
      if new.created_by is distinct from old.created_by then
        raise exception 'Pemilik tiket tidak dapat diubah.';
      end if;
      if new.status is distinct from old.status then
        raise exception 'Role user tidak diizinkan mengubah status tiket.';
      end if;
      if new.resolved_at is distinct from old.resolved_at
         or new.solution is distinct from old.solution
         or new.pic_id is distinct from old.pic_id
         or new.pic_name is distinct from old.pic_name then
        raise exception 'Role user tidak diizinkan mengubah PIC, solusi, atau waktu selesai tiket.';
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

-- 8. PERBARUI KEBIJAKAN RLS PADA tickets (ISOLASI KEPEMILIKAN UNTUK ROLE "user")
drop policy if exists "tickets_select_perm" on public.tickets;
create policy "tickets_select_perm" on public.tickets
  for select to authenticated
  using (
    public.is_admin()
    or (
      not public.is_regular_user()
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
      not public.is_regular_user()
      and (public.has_permission('tickets', 'create') or public.has_permission('quick_log', 'create'))
    )
    or (
      public.is_regular_user()
      and (public.has_permission('tickets', 'create') or public.has_permission('quick_log', 'create'))
      and created_by = auth.uid()
      and status in ('Open', 'Pending')
      and resolved_at is null
    )
  );

drop policy if exists "tickets_update_perm" on public.tickets;
create policy "tickets_update_perm" on public.tickets
  for update to authenticated
  using (
    public.is_admin()
    or (
      not public.is_regular_user()
      and public.has_permission('tickets', 'edit')
    )
    or (
      public.is_regular_user()
      and public.has_permission('tickets', 'edit')
      and created_by = auth.uid()
      and status in ('Open', 'Pending')
    )
  )
  with check (
    public.is_admin()
    or (
      not public.is_regular_user()
      and public.has_permission('tickets', 'edit')
    )
    or (
      public.is_regular_user()
      and public.has_permission('tickets', 'edit')
      and created_by = auth.uid()
      and status in ('Open', 'Pending')
      and resolved_at is null
    )
  );

drop policy if exists "tickets_delete_perm" on public.tickets;
create policy "tickets_delete_perm" on public.tickets
  for delete to authenticated
  using (
    public.is_admin()
    or (
      not public.is_regular_user()
      and public.has_permission('tickets', 'delete')
    )
    or (
      public.is_regular_user()
      and public.has_permission('tickets', 'delete')
      and created_by = auth.uid()
    )
  );

-- 9. ISOLASI ticket_history & ticket_attachments UNTUK ROLE "user"
drop policy if exists "ticket_history_select_perm" on public.ticket_history;
create policy "ticket_history_select_perm" on public.ticket_history
  for select to authenticated
  using (
    public.is_admin()
    or (
      not public.is_regular_user()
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
      not public.is_regular_user()
      and public.is_active_user()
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
      )
    )
  );

drop policy if exists "ticket_attachments_select_perm" on public.ticket_attachments;
create policy "ticket_attachments_select_perm" on public.ticket_attachments
  for select to authenticated
  using (
    public.is_admin()
    or (
      not public.is_regular_user()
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
      not public.is_regular_user()
      and (public.has_permission('quick_log', 'create') or public.has_permission('tickets', 'edit'))
    )
    or (
      public.is_regular_user()
      and exists (
        select 1 from public.tickets t
        where t.id = ticket_attachments.ticket_id
          and t.created_by = auth.uid()
          and t.status in ('Open', 'Pending')
      )
    )
  );

drop policy if exists "ticket_attachments_delete_perm" on public.ticket_attachments;
create policy "ticket_attachments_delete_perm" on public.ticket_attachments
  for delete to authenticated
  using (
    public.is_admin()
    or (
      not public.is_regular_user()
      and (public.has_permission('tickets', 'delete') or public.has_permission('tickets', 'edit'))
    )
    or (
      public.is_regular_user()
      and exists (
        select 1 from public.tickets t
        where t.id = ticket_attachments.ticket_id
          and t.created_by = auth.uid()
          and t.status in ('Open', 'Pending')
      )
    )
  );
