-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- Bản HTML v5 của trung tâm: Tài chính (chỉ quản trị viên), Marketing, bảo lưu / nghỉ học, nguồn khách.

-- ============ HỌC VIÊN: trạng thái + nguồn ============
alter table public.students
  add column status text not null default '' check (status in ('', 'hold', 'left')),
  add column status_date date,
  add column hold_until date,
  add column status_note text not null default '',
  add column held_class_ids text[] not null default '{}',
  add column left_teacher_ids text[] not null default '{}',
  add column source text not null default '';

alter table public.leads add column source text not null default '';

-- ============ MARKETING: bài đăng (nhân viên dùng được) ============
create table public.posts (
  id text primary key default gen_random_uuid()::text,
  post_date date not null default current_date,
  platform text not null default 'Facebook',
  format text not null default '',
  title text not null default '',
  link text not null default '',
  posted_by text not null default '',
  views integer not null default 0,
  interactions integer not null default 0,
  contacts integer not null default 0,
  cost bigint not null default 0,
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

-- ============ TÀI CHÍNH: chỉ quản trị viên ============
create table public.expenses (
  id text primary key default gen_random_uuid()::text,
  expense_date date not null default current_date,
  category text not null default 'Khác',
  amount bigint not null default 0,
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);

-- Lương/giờ nhân viên tách khỏi bảng staff (staff thì ai cũng đọc được).
create table public.staff_rates (
  staff_id text primary key references public.staff (id) on delete cascade,
  hourly_rate bigint not null default 0,
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid
);

do $$
declare t text;
begin
  foreach t in array array['posts', 'expenses', 'staff_rates'] loop
    execute format('create trigger set_row_meta before insert or update on public.%I for each row execute function public.set_row_meta()', t);
    execute format('create trigger keep_created before update on public.%I for each row execute function public.keep_created()', t);
    execute format('create trigger write_audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- posts: như các bảng có thùng rác khác.
create policy "read: active users" on public.posts for select to authenticated using (public.is_active_user());
create policy "insert: active users" on public.posts for insert to authenticated
  with check (public.is_active_user() and (deleted_at is null or public.is_admin()));
create policy "update: active users, trash = admin" on public.posts for update to authenticated
  using (public.is_active_user() and (deleted_at is null or public.is_admin())) with check (public.is_active_user());
create policy "delete: admin" on public.posts for delete to authenticated using (public.is_admin());

-- expenses, staff_rates: mọi thao tác chỉ quản trị viên. Nhân viên đọc ra 0 dòng.
create policy "all: admin" on public.expenses for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "all: admin" on public.staff_rates for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.posts, public.expenses, public.staff_rates from anon;

-- Lịch sử thay đổi của chi phí / lương nhân viên cũng chỉ admin đọc (audit_log vốn đã chỉ admin đọc).

alter publication supabase_realtime add table public.posts, public.expenses, public.staff_rates;
