-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- Trigger lấy chi nhánh theo dòng cha phải tra bảng cha với quyền hệ thống:
-- nếu chạy bằng quyền người dùng, RLS che mất lớp của chi nhánh khác và giá trị client gửi lên được giữ nguyên.
alter function public.fill_branch_from_parent() security definer;
