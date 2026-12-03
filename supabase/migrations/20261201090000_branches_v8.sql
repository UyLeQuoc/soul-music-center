-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- Nhiều chi nhánh (mỗi chi nhánh dữ liệu riêng, cùng giao diện; quản trị viên tự tạo chi nhánh mới)
-- + bản HTML v8-1: lịch học bù, hoa hồng nhân viên, tài khoản nhận lương, sự kiện marketing, tự cập nhật lượt xem.

-- ============ CHI NHÁNH ============
create table public.branches (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  address text not null default '',
  sort integer not null default 0,
  active boolean not null default true,
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid
);
insert into public.branches (id, name, address, sort) values ('cn1', 'Chi nhánh 1', '38 Đường D4, Jamona City, Quận 7, Tp.HCM', 1);

-- Tài khoản nhân viên được vào những chi nhánh nào (quản trị viên vào tất cả).
alter table public.profiles add column branch_ids text[] not null default '{}';
update public.profiles set branch_ids = '{cn1}';

create or replace function public.can_access_branch(b text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active and (role = 'admin' or b = any (branch_ids))
  )
$$;

-- ============ v8-1: CỘT / BẢNG MỚI ============
alter table public.classes
  add column is_makeup boolean not null default false,
  add column makeup_date date;

alter table public.staff_rates
  add column commission_new_pct numeric not null default 0,
  add column commission_renew_pct numeric not null default 0;

alter table public.posts
  add column stats_updated_at timestamptz,
  add column stats_error text not null default '',
  add column stats_history jsonb not null default '[]';

-- Hoa hồng / thưởng nhập tay (chỉ quản trị viên)
create table public.commissions (
  id text primary key default gen_random_uuid()::text,
  staff_id text not null references public.staff (id) on delete cascade,
  commission_date date not null default current_date,
  amount bigint not null default 0,
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

-- Tài khoản ngân hàng nhận lương của GV / NV (chỉ quản trị viên)
create table public.payee_accounts (
  person_type text not null check (person_type in ('teacher', 'staff')),
  person_id text not null,
  bank_code text not null default '',
  account_no text not null default '',
  holder text not null default '',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  primary key (person_type, person_id)
);

-- Sự kiện / hoạt động marketing (nhân viên dùng được)
create table public.marketing_events (
  id text primary key default gen_random_uuid()::text,
  event_date date not null default current_date,
  type text not null default 'Sự kiện / Open day',
  name text not null default '',
  place text not null default '',
  cost bigint not null default 0,
  attendees integer not null default 0,
  contacts integer not null default 0,
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

-- Khoá API lấy lượt xem (dùng chung mọi chi nhánh, chỉ quản trị viên; Edge Function đọc bằng service role)
create table public.integrations (
  id smallint primary key default 1 check (id = 1),
  youtube_api_key text not null default '',
  stats_url text not null default '',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid
);
insert into public.integrations (id) values (1);

-- ============ GẮN CHI NHÁNH CHO MỌI BẢNG NGHIỆP VỤ ============
do $$
declare t text;
begin
  foreach t in array array['teachers', 'staff', 'leads', 'students', 'classes', 'attendance_sessions', 'attendance_marks',
    'invoices', 'extra_shifts', 'staff_shifts', 'posts', 'expenses', 'staff_rates', 'commissions', 'payee_accounts', 'marketing_events'] loop
    execute format('alter table public.%I add column branch_id text references public.branches (id) on delete restrict', t);
    execute format('update public.%I set branch_id = %L', t, 'cn1');
    execute format('alter table public.%I alter column branch_id set not null', t);
    -- Tạm cho bản frontend cũ chạy tiếp tới khi bản mới deploy (bản mới luôn gửi branch_id). Gỡ ở migration sau.
    execute format('alter table public.%I alter column branch_id set default %L', t, 'cn1');
    execute format('create index on public.%I (branch_id)', t);
  end loop;
end $$;

-- Dòng con tự lấy chi nhánh của dòng cha (client không cần gửi).
create or replace function public.fill_branch_from_parent()
returns trigger language plpgsql set search_path = '' as $$
declare v text;
begin
  -- Luôn lấy theo dòng cha, kể cả khi client gửi hay cột có giá trị mặc định.
  if tg_table_name in ('attendance_sessions', 'attendance_marks') then
    select branch_id into v from public.classes where id = new.class_id;
  elsif tg_table_name in ('staff_rates', 'commissions') then
    select branch_id into v from public.staff where id = new.staff_id;
  elsif tg_table_name = 'payee_accounts' then
    if new.person_type = 'teacher' then
      select branch_id into v from public.teachers where id = new.person_id;
    else
      select branch_id into v from public.staff where id = new.person_id;
    end if;
  end if;
  new.branch_id := coalesce(v, new.branch_id);
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['attendance_sessions', 'attendance_marks', 'staff_rates', 'commissions', 'payee_accounts'] loop
    execute format('create trigger a_fill_branch before insert or update on public.%I for each row execute function public.fill_branch_from_parent()', t);
  end loop;
end $$;

-- ============ CÀI ĐẶT THEO CHI NHÁNH ============
alter table public.settings add column branch_id text references public.branches (id) on delete cascade;
update public.settings set branch_id = 'cn1';
alter table public.settings alter column branch_id set not null;
alter table public.settings drop constraint settings_pkey;
alter table public.settings drop constraint if exists settings_id_check;
alter table public.settings drop column id;
alter table public.settings add primary key (branch_id);

-- ============ LỊCH SỬ: ghi chi nhánh ============
alter table public.audit_log add column branch_id text;
create index on public.audit_log (branch_id, at desc);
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
    v_row ->> 'branch_id' || case when tg_table_name = 'settings' then '' end,
    concat_ws('|', v_row ->> 'session_date', v_row ->> 'class_id', v_row ->> 'student_id', v_row ->> 'staff_id', v_row ->> 'person_id')
  );
  select coalesce(nullif(full_name, ''), email) into v_name from public.profiles where id = (select auth.uid());
  insert into public.audit_log (actor, actor_name, table_name, row_key, action, old_data, new_data, branch_id)
  values ((select auth.uid()), coalesce(v_name, 'Hệ thống'), tg_table_name, v_key, v_action, v_old, v_new,
    case when tg_table_name = 'branches' then v_row ->> 'id' else v_row ->> 'branch_id' end);
  return null;
end $$;

-- ============ TRIGGER CHUNG CHO BẢNG MỚI ============
do $$
declare t text;
begin
  foreach t in array array['branches', 'commissions', 'payee_accounts', 'marketing_events', 'integrations'] loop
    execute format('create trigger set_row_meta before insert or update on public.%I for each row execute function public.set_row_meta()', t);
    execute format('create trigger keep_created before update on public.%I for each row execute function public.keep_created()', t);
    execute format('create trigger write_audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ============ PHÂN QUYỀN: viết lại mọi policy kèm điều kiện chi nhánh ============
do $$
declare
  t text;
  p record;
  scoped text[] := array['teachers', 'staff', 'leads', 'students', 'classes', 'attendance_sessions', 'attendance_marks',
    'invoices', 'extra_shifts', 'staff_shifts', 'posts', 'expenses', 'staff_rates', 'commissions', 'payee_accounts', 'marketing_events', 'settings'];
  soft text[] := array['teachers', 'staff', 'leads', 'students', 'classes', 'invoices', 'extra_shifts', 'staff_shifts', 'posts', 'marketing_events'];
  admin_only text[] := array['expenses', 'staff_rates', 'commissions', 'payee_accounts'];
begin
  foreach t in array scoped loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;

  foreach t in array soft loop
    execute format('create policy "read: branch" on public.%I for select to authenticated using (public.can_access_branch(branch_id))', t);
    execute format('create policy "insert: branch" on public.%I for insert to authenticated with check (public.can_access_branch(branch_id) and (deleted_at is null or public.is_admin()))', t);
    execute format('create policy "update: branch, trash = admin" on public.%I for update to authenticated using (public.can_access_branch(branch_id) and (deleted_at is null or public.is_admin())) with check (public.can_access_branch(branch_id))', t);
    execute format('create policy "delete: admin" on public.%I for delete to authenticated using (public.is_admin())', t);
  end loop;

  foreach t in array array['attendance_sessions', 'attendance_marks'] loop
    execute format('create policy "write: branch" on public.%I for all to authenticated using (public.can_access_branch(branch_id)) with check (public.can_access_branch(branch_id))', t);
  end loop;

  foreach t in array admin_only loop
    execute format('create policy "all: admin" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

create policy "read: branch" on public.settings for select to authenticated using (public.can_access_branch(branch_id));
create policy "write: admin" on public.settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "read: branch" on public.branches for select to authenticated using (public.can_access_branch(id));
create policy "write: admin" on public.branches for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "all: admin" on public.integrations for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.branches, public.commissions, public.payee_accounts, public.marketing_events, public.integrations from anon;

-- ============ DỮ LIỆU: buổi ghi chú đúng "học bù" thành lịch học bù (như sweepMk của v8-1) ============
update public.classes
set is_makeup = true,
    makeup_date = (current_date + ((weekday - extract(dow from current_date)::int + 7) % 7))
where not is_makeup and lower(trim(note)) = 'học bù';

alter publication supabase_realtime add table public.branches, public.commissions, public.payee_accounts, public.marketing_events;
