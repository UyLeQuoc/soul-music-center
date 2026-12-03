-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- Gỡ giá trị mặc định 'cn1' tạm thời của branch_id (đặt ở 20261201090000_branches_v8 để bản frontend cũ chạy tiếp).
-- Bản frontend mới luôn gửi branch_id (data.ts: save, setMark(s), setSession, bulkUpsert, setStaffRate, setPayee),
-- bảng con lấy chi nhánh từ bảng cha (fill_branch_from_parent). Chạy SAU khi bản frontend mới đã lên production.
do $$
declare t text;
begin
  foreach t in array array['teachers', 'staff', 'leads', 'students', 'classes', 'attendance_sessions', 'attendance_marks',
    'invoices', 'extra_shifts', 'staff_shifts', 'posts', 'expenses', 'staff_rates', 'commissions', 'payee_accounts', 'marketing_events'] loop
    execute format('alter table public.%I alter column branch_id drop default', t);
  end loop;
end $$;
