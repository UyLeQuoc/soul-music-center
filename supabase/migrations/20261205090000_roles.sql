-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- Phân quyền 5 vai trò:
--   admin        (Quản trị viên): tối cao, toàn quyền mọi chi nhánh + quản lý Chi nhánh, Integrations, tài khoản quản trị.
--   branch_admin (Quản trị chi nhánh): toàn quyền trong các chi nhánh được giao (gồm Tài chính, Cài đặt, Thùng rác, Lịch sử, Tài khoản nhân viên/quản lý/GV của chi nhánh đó).
--   manager      (Quản lý): như nhân viên + xem Báo cáo (phần không phải tài chính/nhân sự admin).
--   staff        (Nhân viên): vận hành hằng ngày, xoá = chuyển vào thùng rác.
--   teacher      (Giáo viên): chỉ xem lịch dạy của chính mình (chỉ đọc) và tự nhập/sửa/xoá mềm lịch rảnh của chính mình.

-- ============ 1. VAI TRÒ & LIÊN KẾT GIÁO VIÊN ============
alter type public.app_role add value if not exists 'manager';
alter type public.app_role add value if not exists 'teacher';
alter type public.app_role add value if not exists 'branch_admin';

alter table public.profiles
  add column if not exists teacher_id text references public.teachers (id) on delete set null;

create index if not exists profiles_teacher_id_idx
  on public.profiles (teacher_id)
  where teacher_id is not null;

-- ============ 2. HÀM PHÂN QUYỀN (SO SÁNH role::text ĐỂ CHẠY AN TOÀN TRONG CÙNG TRANSACTION VỚI ALTER TYPE) ============
-- Toàn quyền trong chi nhánh `b`: admin (mọi chi nhánh) hoặc branch_admin có `b` trong branch_ids.
create or replace function public.is_branch_admin(b text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and active
      and (
        role::text = 'admin'
        or (role::text = 'branch_admin' and b = any (branch_ids))
      )
  )
$$;

create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active and role::text = 'teacher'
  )
$$;

create or replace function public.my_teacher_id()
returns text language sql stable security definer set search_path = public as $$
  select teacher_id from public.profiles
  where id = (select auth.uid()) and active and role::text = 'teacher'
$$;

-- Lớp được phân công trực tiếp cho giáo viên hiện tại (cố định hoặc học bù).
-- security definer để các policy RLS trên classes/students/attendance_* gọi mà không bị đệ quy.
create or replace function public.teacher_own_class_ids()
returns setof text language sql stable security definer set search_path = public as $$
  with me as (
    select teacher_id, branch_ids
    from public.profiles
    where id = (select auth.uid()) and active and role::text = 'teacher' and teacher_id is not null
  )
  select c.id
  from public.classes c
  join me on c.branch_id = any (me.branch_ids)
  where c.deleted_at is null and c.teacher_id = me.teacher_id
$$;

-- Toàn bộ lớp giáo viên hiện tại được phép thấy:
-- 1) Lớp có teacher_id = my_teacher_id() (cố định + học bù)
-- 2) Lớp có buổi dạy thay trong attendance_sessions với teacher_id = my_teacher_id()
-- 3) Dòng học bù "học chung" (is_makeup = true, meta->>'joins' = host.id) gắn vào một lớp thuộc (1) hoặc (2)
create or replace function public.teacher_class_ids()
returns setof text language sql stable security definer set search_path = public as $$
  with me as (
    select teacher_id, branch_ids
    from public.profiles
    where id = (select auth.uid()) and active and role::text = 'teacher' and teacher_id is not null
  ),
  direct as (
    select c.id
    from public.classes c
    join me on c.branch_id = any (me.branch_ids)
    where c.deleted_at is null
      and (
        c.teacher_id = me.teacher_id
        or exists (
          select 1 from public.attendance_sessions s
          where s.class_id = c.id and s.teacher_id = me.teacher_id
        )
      )
  )
  select id from direct
  union
  select g.id
  from public.classes g
  join me on g.branch_id = any (me.branch_ids)
  where g.deleted_at is null
    and g.is_makeup
    and (g.meta ->> 'joins') in (select id from direct)
$$;

-- Học viên xuất hiện trong các lớp mà giáo viên được thấy (kể cả học viên học bù học chung).
create or replace function public.teacher_student_ids()
returns setof text language sql stable security definer set search_path = public as $$
  select distinct sid
  from public.classes c
  cross join lateral unnest(c.student_ids) as sid
  where c.id in (select * from public.teacher_class_ids())
$$;

-- Giáo viên cần hiển thị tên cho giáo viên hiện tại: chính họ + GV trên lớp họ dạy thay / GV dạy thay lớp của họ.
create or replace function public.teacher_visible_teacher_ids()
returns setof text language sql stable security definer set search_path = public as $$
  with me as (
    select teacher_id
    from public.profiles
    where id = (select auth.uid()) and active and role::text = 'teacher' and teacher_id is not null
  ),
  cls as (
    select id, teacher_id from public.classes where id in (select * from public.teacher_class_ids())
  )
  select teacher_id from me
  union
  select teacher_id from cls where teacher_id is not null
  union
  select s.teacher_id
  from public.attendance_sessions s
  where s.teacher_id is not null
    and (
      s.teacher_id in (select teacher_id from me)
      or s.class_id in (select * from public.teacher_own_class_ids())
    )
$$;

grant execute on function
  public.is_branch_admin(text),
  public.is_teacher(),
  public.my_teacher_id(),
  public.teacher_own_class_ids(),
  public.teacher_class_ids(),
  public.teacher_student_ids(),
  public.teacher_visible_teacher_ids()
to authenticated;

revoke execute on function
  public.is_branch_admin(text),
  public.is_teacher(),
  public.my_teacher_id(),
  public.teacher_own_class_ids(),
  public.teacher_class_ids(),
  public.teacher_student_ids(),
  public.teacher_visible_teacher_ids()
from anon;

-- ============ 3. RLS: QUẢN TRỊ CHI NHÁNH + SIẾT QUYỀN GIÁO VIÊN ============
do $$
declare
  t text;
  -- Bảng mềm giáo viên đọc có lọc (nhưng không được ghi).
  soft_teacher_read text[] := array['teachers', 'students', 'classes'];
  -- Bảng mềm giáo viên không được đọc lẫn ghi.
  soft_teacher_none text[] := array[
    'staff', 'leads', 'invoices', 'extra_shifts', 'staff_shifts',
    'posts', 'marketing_events', 'tasks'
  ];
  -- Bảng tài chính / lương theo chi nhánh: admin & branch_admin của chi nhánh đó.
  branch_admin_only text[] := array['expenses', 'incomes', 'staff_rates', 'commissions', 'payee_accounts'];
begin
  -- 3a. Bảng mềm giáo viên đọc có lọc: cập nhật insert/update/delete dùng is_branch_admin(branch_id) và chặn is_teacher().
  foreach t in array soft_teacher_read loop
    execute format('drop policy if exists "insert: branch" on public.%I', t);
    execute format('drop policy if exists "update: branch, trash = admin" on public.%I', t);
    execute format('drop policy if exists "delete: admin" on public.%I', t);
    execute format(
      'create policy "insert: branch" on public.%I for insert to authenticated with check (public.can_access_branch(branch_id) and (deleted_at is null or public.is_branch_admin(branch_id)) and not public.is_teacher())',
      t
    );
    execute format(
      'create policy "update: branch, trash = admin" on public.%I for update to authenticated using (public.can_access_branch(branch_id) and (deleted_at is null or public.is_branch_admin(branch_id)) and not public.is_teacher()) with check (public.can_access_branch(branch_id) and not public.is_teacher())',
      t
    );
    execute format(
      'create policy "delete: admin" on public.%I for delete to authenticated using (public.is_branch_admin(branch_id))',
      t
    );
  end loop;

  -- 3b. Bảng mềm nhạy cảm: chặn giáo viên cả đọc lẫn ghi; thùng rác & xoá hẳn dùng is_branch_admin(branch_id).
  foreach t in array soft_teacher_none loop
    execute format('drop policy if exists "read: branch" on public.%I', t);
    execute format('drop policy if exists "insert: branch" on public.%I', t);
    execute format('drop policy if exists "update: branch, trash = admin" on public.%I', t);
    execute format('drop policy if exists "delete: admin" on public.%I', t);
    execute format(
      'create policy "read: branch" on public.%I for select to authenticated using (public.can_access_branch(branch_id) and not public.is_teacher())',
      t
    );
    execute format(
      'create policy "insert: branch" on public.%I for insert to authenticated with check (public.can_access_branch(branch_id) and (deleted_at is null or public.is_branch_admin(branch_id)) and not public.is_teacher())',
      t
    );
    execute format(
      'create policy "update: branch, trash = admin" on public.%I for update to authenticated using (public.can_access_branch(branch_id) and (deleted_at is null or public.is_branch_admin(branch_id)) and not public.is_teacher()) with check (public.can_access_branch(branch_id) and not public.is_teacher())',
      t
    );
    execute format(
      'create policy "delete: admin" on public.%I for delete to authenticated using (public.is_branch_admin(branch_id))',
      t
    );
  end loop;

  -- 3c. Bảng tài chính / lương theo chi nhánh: admin hoặc branch_admin của chi nhánh đó.
  foreach t in array branch_admin_only loop
    execute format('drop policy if exists "all: admin" on public.%I', t);
    execute format(
      'create policy "all: admin" on public.%I for all to authenticated using (public.is_branch_admin(branch_id)) with check (public.is_branch_admin(branch_id))',
      t
    );
  end loop;
end $$;

-- 3d. Siết quyền ĐỌC của giáo viên trên teachers, classes, students, attendance_sessions, attendance_marks (chỉ lớp/học viên/buổi của mình).
drop policy if exists "read: branch" on public.teachers;
create policy "read: branch" on public.teachers for select to authenticated
  using (
    public.can_access_branch(branch_id)
    and (not public.is_teacher() or id in (select * from public.teacher_visible_teacher_ids()))
  );

drop policy if exists "read: branch" on public.classes;
create policy "read: branch" on public.classes for select to authenticated
  using (
    public.can_access_branch(branch_id)
    and (not public.is_teacher() or id in (select * from public.teacher_class_ids()))
  );

drop policy if exists "read: branch" on public.students;
create policy "read: branch" on public.students for select to authenticated
  using (
    public.can_access_branch(branch_id)
    and (not public.is_teacher() or id in (select * from public.teacher_student_ids()))
  );

drop policy if exists "write: branch" on public.attendance_sessions;
drop policy if exists "read: branch" on public.attendance_sessions;
drop policy if exists "insert: branch" on public.attendance_sessions;
drop policy if exists "update: branch" on public.attendance_sessions;
drop policy if exists "delete: branch" on public.attendance_sessions;
create policy "read: branch" on public.attendance_sessions for select to authenticated
  using (
    public.can_access_branch(branch_id)
    and (
      not public.is_teacher()
      or teacher_id = public.my_teacher_id()
      or class_id in (select * from public.teacher_own_class_ids())
    )
  );
create policy "insert: branch" on public.attendance_sessions for insert to authenticated
  with check (public.can_access_branch(branch_id) and not public.is_teacher());
create policy "update: branch" on public.attendance_sessions for update to authenticated
  using (public.can_access_branch(branch_id) and not public.is_teacher())
  with check (public.can_access_branch(branch_id) and not public.is_teacher());
create policy "delete: branch" on public.attendance_sessions for delete to authenticated
  using (public.can_access_branch(branch_id) and not public.is_teacher());

drop policy if exists "write: branch" on public.attendance_marks;
drop policy if exists "read: branch" on public.attendance_marks;
drop policy if exists "insert: branch" on public.attendance_marks;
drop policy if exists "update: branch" on public.attendance_marks;
drop policy if exists "delete: branch" on public.attendance_marks;
create policy "read: branch" on public.attendance_marks for select to authenticated
  using (
    public.can_access_branch(branch_id)
    and (not public.is_teacher() or class_id in (select * from public.teacher_class_ids()))
  );
create policy "insert: branch" on public.attendance_marks for insert to authenticated
  with check (public.can_access_branch(branch_id) and not public.is_teacher());
create policy "update: branch" on public.attendance_marks for update to authenticated
  using (public.can_access_branch(branch_id) and not public.is_teacher())
  with check (public.can_access_branch(branch_id) and not public.is_teacher());
create policy "delete: branch" on public.attendance_marks for delete to authenticated
  using (public.can_access_branch(branch_id) and not public.is_teacher());

-- 3e. KPI: admin hoặc branch_admin ghi theo chi nhánh; chặn giáo viên đọc.
drop policy if exists "read: branch" on public.kpis;
drop policy if exists "insert: admin" on public.kpis;
drop policy if exists "update: admin" on public.kpis;
drop policy if exists "delete: admin" on public.kpis;
create policy "read: branch" on public.kpis for select to authenticated
  using (public.can_access_branch(branch_id) and not public.is_teacher());
create policy "insert: admin" on public.kpis for insert to authenticated
  with check (public.is_branch_admin(branch_id));
create policy "update: admin" on public.kpis for update to authenticated
  using (public.is_branch_admin(branch_id))
  with check (public.is_branch_admin(branch_id));
create policy "delete: admin" on public.kpis for delete to authenticated
  using (public.is_branch_admin(branch_id));

-- 3f. Cài đặt theo chi nhánh: admin hoặc branch_admin của chi nhánh đó ghi được.
drop policy if exists "write: admin" on public.settings;
create policy "write: admin" on public.settings for all to authenticated
  using (public.is_branch_admin(branch_id))
  with check (public.is_branch_admin(branch_id));

-- 3g. Lịch sử thay đổi: admin đọc tất cả; branch_admin đọc lịch sử của các chi nhánh mình quản lý.
drop policy if exists "read: admin" on public.audit_log;
create policy "read: admin" on public.audit_log for select to authenticated
  using (public.is_admin() or (branch_id is not null and public.is_branch_admin(branch_id)));

-- 3h. Profiles: giáo viên chỉ đọc hồ sơ của chính mình; update vẫn chỉ super admin (branch_admin thao tác qua Edge Function admin-users).
drop policy if exists "read: active users" on public.profiles;
create policy "read: active users" on public.profiles for select to authenticated
  using ((public.is_active_user() and not public.is_teacher()) or id = (select auth.uid()));

-- 3i. Schedules: admin/branch_admin/manager/staff theo chi nhánh (thùng rác & xoá hẳn = is_branch_admin); giáo viên chỉ đọc & ghi lịch rảnh (free/off) của chính mình.
drop policy if exists "read: branch" on public.schedules;
drop policy if exists "insert: branch" on public.schedules;
drop policy if exists "update: branch, trash = admin" on public.schedules;
drop policy if exists "delete: admin" on public.schedules;
drop policy if exists "insert: teacher own schedules" on public.schedules;
drop policy if exists "update: teacher own schedules" on public.schedules;

create policy "read: branch" on public.schedules for select to authenticated
  using (
    public.can_access_branch(branch_id)
    and (
      not public.is_teacher()
      or (person_type = 'teacher' and person_id = public.my_teacher_id())
    )
  );

create policy "insert: branch" on public.schedules for insert to authenticated
  with check (
    public.can_access_branch(branch_id)
    and (deleted_at is null or public.is_branch_admin(branch_id))
    and not public.is_teacher()
  );

create policy "update: branch, trash = admin" on public.schedules for update to authenticated
  using (
    public.can_access_branch(branch_id)
    and (deleted_at is null or public.is_branch_admin(branch_id))
    and not public.is_teacher()
  )
  with check (public.can_access_branch(branch_id) and not public.is_teacher());

create policy "delete: admin" on public.schedules for delete to authenticated
  using (public.is_branch_admin(branch_id));

create policy "insert: teacher own schedules" on public.schedules for insert to authenticated
  with check (
    public.is_teacher()
    and public.can_access_branch(branch_id)
    and deleted_at is null
    and person_type = 'teacher'
    and person_id = public.my_teacher_id()
    and kind in ('free', 'off')
    and cover_for = ''
  );

create policy "update: teacher own schedules" on public.schedules for update to authenticated
  using (
    public.is_teacher()
    and public.can_access_branch(branch_id)
    and deleted_at is null
    and person_type = 'teacher'
    and person_id = public.my_teacher_id()
    and kind in ('free', 'off')
  )
  with check (
    public.is_teacher()
    and public.can_access_branch(branch_id)
    and person_type = 'teacher'
    and person_id = public.my_teacher_id()
    and kind in ('free', 'off')
    and cover_for = ''
  );

-- ============ 4. LOAD_BRANCH: LỌC & RÚT GỌN DỮ LIỆU CHO GIÁO VIÊN ============
-- security invoker: RLS vẫn áp dụng cho mọi vai trò (branch_admin nhận đủ dữ liệu chi nhánh được giao, không nhận chi nhánh khác).
create or replace function public.load_branch(p_branch text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'settings', case when public.is_teacher() then
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'branch_id', t.branch_id,
          'center_name', t.center_name,
          'address', t.address,
          'default_maker', '',
          'late_grace_min', 0,
          'late_penalty_pct', 0,
          'bank_code', '',
          'bank_account', '',
          'bank_holder', '',
          'extra', '{}'::jsonb
        ))
        from public.settings t where t.branch_id = p_branch
      ), '[]'::jsonb)
    else
      coalesce((select jsonb_agg(t) from public.settings t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'teachers', case when public.is_teacher() then
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id,
          'branch_id', t.branch_id,
          'name', t.name,
          'phone', '',
          'rate_1on1', 0,
          'rate_group', 0,
          'meta', case when t.meta -> 'subjects' is not null then jsonb_build_object('subjects', t.meta -> 'subjects') else '{}'::jsonb end,
          'deleted_at', t.deleted_at
        ))
        from public.teachers t
        where t.branch_id = p_branch and t.id in (select * from public.teacher_visible_teacher_ids())
      ), '[]'::jsonb)
    else
      coalesce((select jsonb_agg(t) from public.teachers t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'staff', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.staff t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'leads', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.leads t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'students', case when public.is_teacher() then
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id,
          'branch_id', t.branch_id,
          'name', t.name,
          'phone', '',
          'parent', '',
          'subject', t.subject,
          'level', t.level,
          'package_sessions', 0,
          'package_fee', 0,
          'opening_balance', 0,
          'code', t.code,
          'code_manual', false,
          'reg_year', null,
          'lead_id', null,
          'status', t.status,
          'status_date', null,
          'hold_until', null,
          'status_note', '',
          'held_class_ids', '[]'::jsonb,
          'left_teacher_ids', '[]'::jsonb,
          'source', '',
          'referrer', '',
          'meta', '{}'::jsonb,
          'deleted_at', t.deleted_at
        ))
        from public.students t
        where t.branch_id = p_branch and t.id in (select * from public.teacher_student_ids())
      ), '[]'::jsonb)
    else
      coalesce((select jsonb_agg(t) from public.students t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'classes', case when public.is_teacher() then
      coalesce((
        select jsonb_agg(t) from public.classes t
        where t.branch_id = p_branch and t.id in (select * from public.teacher_class_ids())
      ), '[]'::jsonb)
    else
      coalesce((select jsonb_agg(t) from public.classes t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'attendance_sessions', case when public.is_teacher() then
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'session_date', t.session_date,
          'class_id', t.class_id,
          'branch_id', t.branch_id,
          'teacher_id', t.teacher_id,
          'teacher_status', t.teacher_status,
          'arrival_time', '',
          'meta', case when t.meta -> 'time' is not null then jsonb_build_object('time', t.meta -> 'time') else '{}'::jsonb end
        ))
        from public.attendance_sessions t
        where t.branch_id = p_branch
          and (t.teacher_id = public.my_teacher_id() or t.class_id in (select * from public.teacher_own_class_ids()))
      ), '[]'::jsonb)
    else
      coalesce((select jsonb_agg(t) from public.attendance_sessions t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'attendance_marks', case when public.is_teacher() then
      coalesce((
        select jsonb_agg(t) from public.attendance_marks t
        where t.branch_id = p_branch and t.class_id in (select * from public.teacher_class_ids())
      ), '[]'::jsonb)
    else
      coalesce((select jsonb_agg(t) from public.attendance_marks t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'invoices', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.invoices t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'extra_shifts', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.extra_shifts t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'staff_shifts', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.staff_shifts t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'posts', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.posts t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'expenses', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.expenses t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'incomes', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.incomes t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'staff_rates', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.staff_rates t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'commissions', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.commissions t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'payee_accounts', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.payee_accounts t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'marketing_events', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.marketing_events t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'schedules', case when public.is_teacher() then
      coalesce((
        select jsonb_agg(t) from public.schedules t
        where t.branch_id = p_branch and t.person_type = 'teacher' and t.person_id = public.my_teacher_id()
      ), '[]'::jsonb)
    else
      coalesce((select jsonb_agg(t) from public.schedules t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'tasks', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.tasks t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'kpis', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.kpis t where t.branch_id = p_branch), '[]'::jsonb)
    end,
    'profiles', case when public.is_teacher() then '[]'::jsonb else
      coalesce((select jsonb_agg(t) from public.profiles t), '[]'::jsonb)
    end
  )
$$;
grant execute on function public.load_branch(text) to authenticated;
revoke execute on function public.load_branch(text) from anon;
