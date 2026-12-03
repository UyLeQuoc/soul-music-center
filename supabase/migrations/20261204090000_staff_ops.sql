-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- Additive only: the frontend live before this migration keeps working.
-- Hoan's proposal 2026-12-02 ("Đề xuất cải thiện app quản lý"):
-- 1) schedules: staff work schedule (weekly + per-date cover / day off / extra shift)
--    and teacher free time (weekly or per date), shown as week grids.
-- 2) tasks: to-dos for staff (one-off or repeating daily / weekly / monthly), ticked on the staff card.
-- 3) kpis: monthly targets per staff or for the whole center (revenue, new students, leads, posts). Admin sets them.
-- Check-in / check-out reuses staff_shifts (times in meta), so payroll keeps reading start_time / end_time.

create table public.schedules (
  id text primary key default gen_random_uuid()::text,
  branch_id text not null references public.branches (id) on delete restrict,
  person_type text not null default 'staff' check (person_type in ('staff', 'teacher')),
  person_id text not null,
  -- Weekly row: weekday set, on_date null. Dated row: on_date set (weekday ignored).
  weekday smallint check (weekday between 0 and 6),
  on_date date,
  start_time text not null default '08:00' check (start_time ~ '^\d{2}:\d{2}$'),
  end_time text not null default '12:00' check (end_time ~ '^\d{2}:\d{2}$'),
  -- work: staff shift · free: teacher free time · off: day off on on_date · cover: person_id covers cover_for on on_date
  kind text not null default 'work' check (kind in ('work', 'free', 'off', 'cover')),
  cover_for text not null default '',
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid,
  check (weekday is not null or on_date is not null)
);
create index on public.schedules (branch_id);
create index on public.schedules (branch_id, person_type, person_id);

create table public.tasks (
  id text primary key default gen_random_uuid()::text,
  branch_id text not null references public.branches (id) on delete restrict,
  title text not null,
  -- '' = whoever is on shift
  staff_id text not null default '',
  due_date date not null default current_date,
  due_time text not null default '',
  tag text not null default '',
  -- '' once · day · week (same weekday as due_date) · month (same day of month)
  repeat text not null default '' check (repeat in ('', 'day', 'week', 'month')),
  -- { "<period key>": { "by": "<staff name>", "at": "<iso time>" } }; period key = date / week start / YYYY-MM / 'once'
  done jsonb not null default '{}',
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);
create index on public.tasks (branch_id);

create table public.kpis (
  id text primary key default gen_random_uuid()::text,
  branch_id text not null references public.branches (id) on delete restrict,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  -- '' = the whole center
  staff_id text not null default '',
  kind text not null check (kind in ('revenue', 'new_students', 'leads', 'posts', 'renewals')),
  target numeric not null default 0,
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);
create index on public.kpis (branch_id, month);

do $$
declare t text;
begin
  foreach t in array array['schedules', 'tasks', 'kpis'] loop
    execute format('create trigger set_row_meta before insert or update on public.%I for each row execute function public.set_row_meta()', t);
    execute format('create trigger keep_created before update on public.%I for each row execute function public.keep_created()', t);
    execute format('create trigger write_audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "read: branch" on public.%I for select to authenticated using (public.can_access_branch(branch_id))', t);
    execute format('create policy "delete: admin" on public.%I for delete to authenticated using (public.is_admin())', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
  -- Schedules and tasks: staff add / edit / trash like other soft tables.
  foreach t in array array['schedules', 'tasks'] loop
    execute format('create policy "insert: branch" on public.%I for insert to authenticated with check (public.can_access_branch(branch_id) and (deleted_at is null or public.is_admin()))', t);
    execute format('create policy "update: branch, trash = admin" on public.%I for update to authenticated using (public.can_access_branch(branch_id) and (deleted_at is null or public.is_admin())) with check (public.can_access_branch(branch_id))', t);
  end loop;
end $$;
-- KPI targets: only the admin sets them; staff read them for their card.
create policy "insert: admin" on public.kpis for insert to authenticated with check (public.is_admin() and public.can_access_branch(branch_id));
create policy "update: admin" on public.kpis for update to authenticated using (public.is_admin()) with check (public.is_admin());

alter publication supabase_realtime add table public.schedules, public.tasks, public.kpis;

-- load_branch: same as 20261203090000, plus schedules, tasks, kpis.
create or replace function public.load_branch(p_branch text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'settings', coalesce((select jsonb_agg(t) from public.settings t where t.branch_id = p_branch), '[]'::jsonb),
    'teachers', coalesce((select jsonb_agg(t) from public.teachers t where t.branch_id = p_branch), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(t) from public.staff t where t.branch_id = p_branch), '[]'::jsonb),
    'leads', coalesce((select jsonb_agg(t) from public.leads t where t.branch_id = p_branch), '[]'::jsonb),
    'students', coalesce((select jsonb_agg(t) from public.students t where t.branch_id = p_branch), '[]'::jsonb),
    'classes', coalesce((select jsonb_agg(t) from public.classes t where t.branch_id = p_branch), '[]'::jsonb),
    'attendance_sessions', coalesce((select jsonb_agg(t) from public.attendance_sessions t where t.branch_id = p_branch), '[]'::jsonb),
    'attendance_marks', coalesce((select jsonb_agg(t) from public.attendance_marks t where t.branch_id = p_branch), '[]'::jsonb),
    'invoices', coalesce((select jsonb_agg(t) from public.invoices t where t.branch_id = p_branch), '[]'::jsonb),
    'extra_shifts', coalesce((select jsonb_agg(t) from public.extra_shifts t where t.branch_id = p_branch), '[]'::jsonb),
    'staff_shifts', coalesce((select jsonb_agg(t) from public.staff_shifts t where t.branch_id = p_branch), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(t) from public.posts t where t.branch_id = p_branch), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(t) from public.expenses t where t.branch_id = p_branch), '[]'::jsonb),
    'incomes', coalesce((select jsonb_agg(t) from public.incomes t where t.branch_id = p_branch), '[]'::jsonb),
    'staff_rates', coalesce((select jsonb_agg(t) from public.staff_rates t where t.branch_id = p_branch), '[]'::jsonb),
    'commissions', coalesce((select jsonb_agg(t) from public.commissions t where t.branch_id = p_branch), '[]'::jsonb),
    'payee_accounts', coalesce((select jsonb_agg(t) from public.payee_accounts t where t.branch_id = p_branch), '[]'::jsonb),
    'marketing_events', coalesce((select jsonb_agg(t) from public.marketing_events t where t.branch_id = p_branch), '[]'::jsonb),
    'schedules', coalesce((select jsonb_agg(t) from public.schedules t where t.branch_id = p_branch), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(t) from public.tasks t where t.branch_id = p_branch), '[]'::jsonb),
    'kpis', coalesce((select jsonb_agg(t) from public.kpis t where t.branch_id = p_branch), '[]'::jsonb),
    'profiles', coalesce((select jsonb_agg(t) from public.profiles t), '[]'::jsonb)
  )
$$;
grant execute on function public.load_branch(text) to authenticated;
revoke execute on function public.load_branch(text) from anon;
