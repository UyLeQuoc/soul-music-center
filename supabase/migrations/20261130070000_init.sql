-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- SOUL MUSIC CENTER — schema
-- Quyền: chỉ tài khoản đang hoạt động (profiles.active) mới đọc/ghi được.
--   staff: dùng mọi chức năng, xoá = chuyển vào thùng rác (deleted_at).
--   admin: thêm quản lý tài khoản, cài đặt, khôi phục và xoá hẳn.
-- Mọi thay đổi ghi vào audit_log (ai, lúc nào, trước/sau).

create type public.app_role as enum ('admin', 'staff');

-- ============ TÀI KHOẢN ============
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  role public.app_role not null default 'staff',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and active)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and active and role = 'admin')
$$;

-- Tạo profile khi có user mới (user chỉ được tạo bởi admin qua Edge Function / script).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce((new.raw_app_meta_data ->> 'role')::public.app_role, 'staff')
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ CỘT CHUNG ============
create or replace function public.set_row_meta()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(new.created_by, (select auth.uid()));
  end if;
  return new;
end $$;

-- ============ CÀI ĐẶT (1 dòng) ============
create table public.settings (
  id smallint primary key default 1 check (id = 1),
  center_name text not null default 'SOUL MUSIC CENTER',
  address text not null default '',
  default_maker text not null default '',
  late_grace_min integer not null default 0,
  late_penalty_pct integer not null default 100,
  bank_code text not null default 'MB',
  bank_account text not null default '',
  bank_holder text not null default '',
  extra jsonb not null default '{}',
  created_at timestamptz, created_by uuid,
  updated_at timestamptz, updated_by uuid
);
insert into public.settings (id) values (1);

-- ============ DANH MỤC ============
create table public.teachers (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  phone text not null default '',
  rate_1on1 integer not null default 120000,
  rate_group integer not null default 150000,
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

create table public.staff (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  phone text not null default '',
  role text not null default 'Lễ tân',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

create table public.leads (
  id text primary key default gen_random_uuid()::text,
  seq text not null default '',
  name text not null,
  phone text not null default '',
  parent text not null default '',
  subject text not null default '',
  status text not null default 'Chưa phản hồi',
  advisor text not null default '',
  contact_date date,
  follow_up_date date,
  note text not null default '',
  converted boolean not null default false,
  converted_date date,
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

create table public.students (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  phone text not null default '',
  parent text not null default '',
  subject text not null default 'Piano nhóm',
  level text not null default 'Basics',
  package_sessions integer not null default 8,
  package_fee bigint not null default 0,
  opening_balance integer not null default 0,
  code text not null default '',
  code_manual boolean not null default false,
  reg_year integer,
  lead_id text references public.leads (id) on delete set null,
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

create table public.classes (
  id text primary key default gen_random_uuid()::text,
  subject text not null default 'Piano nhóm',
  student_ids text[] not null default '{}',
  teacher_id text references public.teachers (id) on delete set null,
  weekday smallint not null check (weekday between 0 and 6),
  start_time text not null default '17:00' check (start_time ~ '^\d{2}:\d{2}$'),
  end_time text not null default '18:00' check (end_time ~ '^\d{2}:\d{2}$'),
  room text not null default '',
  level text not null default '',
  note text not null default '',
  is_full boolean not null default false,
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

-- ============ ĐIỂM DANH ============
-- Một buổi = (ngày, lớp). Dòng chỉ tồn tại khi khác lịch mặc định: GV dạy thay, GV nghỉ,
-- trạng thái GV đặt tay, giờ GV đến.
create table public.attendance_sessions (
  session_date date not null,
  class_id text not null references public.classes (id) on delete cascade,
  teacher_id text references public.teachers (id) on delete set null,
  teacher_status text not null default '' check (teacher_status in ('', 'P', 'M', 'A')),
  arrival_time text not null default '' check (arrival_time = '' or arrival_time ~ '^\d{2}:\d{2}$'),
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  primary key (session_date, class_id)
);

-- P có mặt (trừ buổi) · L phép (không trừ) · A không phép (trừ buổi) · B học bù (trừ buổi)
create table public.attendance_marks (
  session_date date not null,
  class_id text not null references public.classes (id) on delete cascade,
  student_id text not null references public.students (id) on delete cascade,
  status text not null check (status in ('P', 'L', 'A', 'B')),
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  primary key (session_date, class_id, student_id)
);
create index on public.attendance_marks (student_id);

-- ============ HỌC PHÍ ============
create table public.invoices (
  id text primary key default gen_random_uuid()::text,
  student_id text not null references public.students (id) on delete cascade,
  issue_date date not null default current_date,
  kind text not null default 'new' check (kind in ('new', 'renew')),
  sessions integer not null default 0,
  base_fee bigint not null default 0,
  discount_pct numeric not null default 0,
  deduction bigint not null default 0,
  amount bigint not null default 0,
  paid boolean not null default false,
  paid_date date,
  method text not null default '',
  collector text not null default '',
  maker text not null default '',
  advisor text not null default '',
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);
create index on public.invoices (student_id);

-- ============ CA LÀM ============
create table public.extra_shifts (
  id text primary key default gen_random_uuid()::text,
  shift_date date not null,
  teacher_id text not null references public.teachers (id) on delete cascade,
  kind text not null default 'g' check (kind in ('1', 'g')),
  hours numeric not null default 1,
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

create table public.staff_shifts (
  id text primary key default gen_random_uuid()::text,
  staff_id text not null references public.staff (id) on delete cascade,
  shift_date date not null,
  shift text not null default 'Sáng',
  start_time text not null default '08:00',
  end_time text not null default '12:00',
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

-- ============ LỊCH SỬ THAY ĐỔI ============
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_name text not null default '',
  table_name text not null,
  row_key text not null,
  action text not null,
  old_data jsonb,
  new_data jsonb
);
create index on public.audit_log (at desc);
create index on public.audit_log (table_name, row_key);

create or replace function public.write_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_key text;
  v_action text := lower(tg_op);
  v_name text;
begin
  if tg_op = 'UPDATE' then
    if (v_old - 'updated_at' - 'updated_by') = (v_new - 'updated_at' - 'updated_by') then
      return null;
    end if;
    if (v_old ->> 'deleted_at') is null and (v_new ->> 'deleted_at') is not null then
      v_action := 'trash';
    elsif (v_old ->> 'deleted_at') is not null and (v_new ->> 'deleted_at') is null then
      v_action := 'restore';
    end if;
  end if;
  v_key := coalesce(
    v_row ->> 'id',
    concat_ws('|', v_row ->> 'session_date', v_row ->> 'class_id', v_row ->> 'student_id')
  );
  select coalesce(nullif(full_name, ''), email) into v_name
    from public.profiles where id = (select auth.uid());
  insert into public.audit_log (actor, actor_name, table_name, row_key, action, old_data, new_data)
  values ((select auth.uid()), coalesce(v_name, 'Hệ thống'), tg_table_name, v_key, v_action, v_old, v_new);
  return null;
end $$;

-- ============ TRIGGER + RLS CHO TỪNG BẢNG ============
do $$
declare
  t text;
  soft_tables text[] := array['teachers', 'staff', 'leads', 'students', 'classes', 'invoices', 'extra_shifts', 'staff_shifts'];
  att_tables text[] := array['attendance_sessions', 'attendance_marks'];
begin
  foreach t in array soft_tables || att_tables || array['settings'] loop
    execute format('create trigger set_row_meta before insert or update on public.%I for each row execute function public.set_row_meta()', t);
    execute format('create trigger write_audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "read: active users" on public.%I for select to authenticated using (public.is_active_user())', t);
  end loop;

  -- Bảng có thùng rác: nhân viên thêm/sửa/chuyển vào thùng rác; chỉ admin sửa dòng đã xoá (khôi phục) và xoá hẳn.
  foreach t in array soft_tables loop
    execute format('create policy "insert: active users" on public.%I for insert to authenticated with check (public.is_active_user() and (deleted_at is null or public.is_admin()))', t);
    execute format('create policy "update: active users, trash = admin" on public.%I for update to authenticated using (public.is_active_user() and (deleted_at is null or public.is_admin())) with check (public.is_active_user())', t);
    execute format('create policy "delete: admin" on public.%I for delete to authenticated using (public.is_admin())', t);
  end loop;

  -- Điểm danh: bấm qua lại các trạng thái là thêm/xoá dòng; lịch sử vẫn nằm trong audit_log.
  foreach t in array att_tables loop
    execute format('create policy "write: active users" on public.%I for all to authenticated using (public.is_active_user()) with check (public.is_active_user())', t);
  end loop;
end $$;

create policy "update: admin" on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Mặc định Supabase cấp quyền rộng cho anon/authenticated; khoá anon lại.
revoke all on all tables in schema public from anon;

-- Thùng rác: nhân viên không được "xoá" một dòng bằng cách đặt deleted_at = null cho dòng đã xoá
-- (đã chặn bởi USING ở policy update). Chặn thêm: không ai được đổi created_by/created_at.
create or replace function public.keep_created()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_at := old.created_at;
  new.created_by := old.created_by;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['teachers', 'staff', 'leads', 'students', 'classes', 'invoices', 'extra_shifts', 'staff_shifts', 'attendance_sessions', 'attendance_marks', 'settings'] loop
    execute format('create trigger keep_created before update on public.%I for each row execute function public.keep_created()', t);
  end loop;
end $$;

-- profiles: ai đăng nhập cũng xem được danh sách (để hiện tên người sửa); chỉ admin sửa.
alter table public.profiles enable row level security;
create policy "read: active users" on public.profiles for select to authenticated
  using (public.is_active_user() or id = (select auth.uid()));
create policy "update: admin" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- audit_log: chỉ admin đọc, không ai ghi tay.
alter table public.audit_log enable row level security;
create policy "read: admin" on public.audit_log for select to authenticated using (public.is_admin());

-- ============ REALTIME ============
alter publication supabase_realtime add table
  public.settings, public.teachers, public.staff, public.leads, public.students, public.classes,
  public.attendance_sessions, public.attendance_marks, public.invoices, public.extra_shifts,
  public.staff_shifts, public.profiles;
