-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- Nạp toàn bộ dữ liệu một chi nhánh trong MỘT lần gọi (thay cho ~19 truy vấn song song).
-- security invoker: RLS vẫn áp dụng (nhân viên không nhận chi phí, lương/giờ, chi nhánh khác).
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
    'staff_rates', coalesce((select jsonb_agg(t) from public.staff_rates t where t.branch_id = p_branch), '[]'::jsonb),
    'commissions', coalesce((select jsonb_agg(t) from public.commissions t where t.branch_id = p_branch), '[]'::jsonb),
    'payee_accounts', coalesce((select jsonb_agg(t) from public.payee_accounts t where t.branch_id = p_branch), '[]'::jsonb),
    'marketing_events', coalesce((select jsonb_agg(t) from public.marketing_events t where t.branch_id = p_branch), '[]'::jsonb),
    'profiles', coalesce((select jsonb_agg(t) from public.profiles t), '[]'::jsonb)
  )
$$;
grant execute on function public.load_branch(text) to authenticated;
revoke execute on function public.load_branch(text) from anon;
