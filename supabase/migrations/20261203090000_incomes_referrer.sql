-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- Additive only: the frontend live before this migration keeps working.
-- 1) students.referrer: who referred the student (Hoan's feedback 2026-12-01).
-- 2) incomes: money received outside tuition invoices, or tuition from before the app
--    (to sync the books from the start of the year). Admin only, like expenses.

alter table public.students add column if not exists referrer text not null default '';

create table public.incomes (
  id text primary key default gen_random_uuid()::text,
  branch_id text not null references public.branches (id) on delete restrict,
  income_date date not null default current_date,
  category text not null default 'Khác',
  -- Optional: tuition entered by hand can still count towards "revenue by subject".
  subject text not null default '',
  amount bigint not null default 0,
  note text not null default '',
  meta jsonb not null default '{}',
  created_at timestamptz, created_by uuid, updated_at timestamptz, updated_by uuid,
  deleted_at timestamptz, deleted_by uuid
);
create index on public.incomes (branch_id);
create index on public.incomes (branch_id, income_date);

create trigger set_row_meta before insert or update on public.incomes for each row execute function public.set_row_meta();
create trigger keep_created before update on public.incomes for each row execute function public.keep_created();
create trigger write_audit after insert or update or delete on public.incomes for each row execute function public.write_audit();
alter table public.incomes enable row level security;

-- Same rule as expenses: every operation is admin only; staff read 0 rows.
create policy "all: admin" on public.incomes for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.incomes from anon;

alter publication supabase_realtime add table public.incomes;

-- load_branch: same as 20261201110000, plus incomes.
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
    'profiles', coalesce((select jsonb_agg(t) from public.profiles t), '[]'::jsonb)
  )
$$;
grant execute on function public.load_branch(text) to authenticated;
revoke execute on function public.load_branch(text) from anon;
