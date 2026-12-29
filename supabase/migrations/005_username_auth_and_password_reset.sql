-- ============================================================================
-- IT Ops Log — Migrasi 005: Autentikasi Berbasis Username & Reset Password
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- Aman dijalankan berulang (idempotent) setelah migrasi 001–004.
-- ============================================================================

-- 1. TAMBAH KOLOM username (UNIQUE) & must_change_password PADA profiles
alter table public.profiles
  add column if not exists username text,
  add column if not exists must_change_password boolean not null default false;

-- Backfill username dari prefix email untuk akun lama yang belum punya username
with normalized as (
  select
    id,
    case
      when length(regexp_replace(lower(split_part(email, '@', 1)), '[^a-z0-9._]', '', 'g')) >= 3
        then left(regexp_replace(lower(split_part(email, '@', 1)), '[^a-z0-9._]', '', 'g'), 28)
      else 'user_' || left(replace(id::text, '-', ''), 8)
    end as base_username,
    row_number() over (
      partition by left(regexp_replace(lower(split_part(email, '@', 1)), '[^a-z0-9._]', '', 'g'), 28)
      order by created_at asc, id asc
    ) as rn
  from public.profiles
  where username is null or btrim(username) = ''
)
update public.profiles p
set username = case
  when n.rn = 1 then n.base_username
  else left(n.base_username, 25) || '_' || n.rn::text
end
from normalized n
where p.id = n.id;

-- Pastikan huruf kecil & valid format username (huruf kecil, angka, titik, underscore)
alter table public.profiles
  drop constraint if exists profiles_username_format_check;

alter table public.profiles
  add constraint profiles_username_format_check
  check (username is not null and username ~ '^[a-z0-9._]{3,32}$');

alter table public.profiles
  alter column username set not null;

create unique index if not exists idx_profiles_username_lower_unique
  on public.profiles (lower(username));

-- 2. RPC AMAN: RESOLVE EMAIL LOGIN DARI USERNAME (untuk halaman login)
-- Mengembalikan maksimal 1 email untuk user aktif berdasarkan exact username.
create or replace function public.resolve_login_email(p_username text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.email
  from public.profiles p
  where lower(p.username) = lower(btrim(coalesce(p_username, '')))
    and p.is_active = true
  limit 1;
$$;

revoke all on function public.resolve_login_email(text) from public;
grant execute on function public.resolve_login_email(text) to anon, authenticated;

-- 3. RPC AMAN: MATIKAN FLAG must_change_password MILIK DIRI SENDIRI
create or replace function public.clear_must_change_password()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Autentikasi diperlukan.';
  end if;

  update public.profiles
  set must_change_password = false,
      updated_at = now()
  where id = auth.uid();

  return true;
end;
$$;

revoke all on function public.clear_must_change_password() from public, anon;
grant execute on function public.clear_must_change_password() to authenticated;

-- 4. PERBARUI TRIGGER handle_new_auth_user AGAR MENYIMPAN username & must_change_password
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  default_role_id uuid;
  user_count integer;
  raw_username text;
  clean_username text;
begin
  select count(*) into user_count from public.profiles;

  if user_count = 0 then
    select id into default_role_id from public.roles where slug = 'admin_it' limit 1;
  else
    select id into default_role_id from public.roles where slug = 'technician' limit 1;
  end if;

  raw_username := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
  clean_username := left(regexp_replace(lower(raw_username), '[^a-z0-9._]', '', 'g'), 32);

  if length(clean_username) < 3 then
    clean_username := 'user_' || left(replace(new.id::text, '-', ''), 8);
  end if;

  if exists (select 1 from public.profiles where lower(username) = clean_username) then
    clean_username := left(clean_username, 27) || '_' || right(replace(new.id::text, '-', ''), 4);
  end if;

  insert into public.profiles (
    id, email, username, full_name, division, role_id, is_active, must_change_password
  )
  values (
    new.id,
    lower(new.email),
    clean_username,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), clean_username),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'division'), ''), 'IT Operations'),
    default_role_id,
    true,
    coalesce((new.raw_user_meta_data ->> 'must_change_password')::boolean, false)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();
