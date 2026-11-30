-- Trigger lấy chi nhánh theo dòng cha phải tra bảng cha với quyền hệ thống:
-- nếu chạy bằng quyền người dùng, RLS che mất lớp của chi nhánh khác và giá trị client gửi lên được giữ nguyên.
alter function public.fill_branch_from_parent() security definer;
