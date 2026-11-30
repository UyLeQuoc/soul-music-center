# SOUL MUSIC CENTER · Quản lý lớp nhạc

Bản web có database thật của app HTML cũ (`legacy/SOUL_DEMO_3-3.html`): mọi máy đăng nhập thấy cùng một dữ liệu,
sửa ở máy này máy khác thấy ngay.

- **Frontend:** Vite + React + Tailwind v4 + shadcn/ui, deploy trên Vercel.
- **Database + đăng nhập:** Supabase (Postgres, Auth, Realtime, Edge Function `admin-users`).
- **Không mất dữ liệu:** xoá = chuyển vào Thùng rác; mọi thay đổi ghi vào Lịch sử thay đổi (bảng `audit_log`);
  sao lưu tự động mỗi đêm bằng GitHub Actions; nút tải file sao lưu JSON trong Cài đặt (mở được bằng app HTML cũ).

## Quyền

| Vai trò | Được làm |
| --- | --- |
| Nhân viên | Mọi chức năng: điểm danh, lịch học, học viên, tiềm năng, học phí, giáo viên, nhân viên, báo cáo. Xoá thì vào thùng rác. |
| Quản trị viên | Thêm: tài khoản, cài đặt, lịch sử thay đổi, thùng rác (khôi phục, xoá hẳn), khôi phục từ file. |

Không ai tự đăng ký được. Quản trị viên tạo tài khoản ở mục **Tài khoản** (email + mật khẩu ban đầu), người dùng tự đổi
mật khẩu bằng nút chìa khoá ở góc dưới sidebar.

## Chạy trên máy

```bash
pnpm install
cp .env.example .env.local   # điền khoá Supabase
pnpm dev
```

## Script

```bash
# Nhập (hoặc nhập lại, không trùng) file sao lưu JSON của app HTML cũ
node --env-file=.env.local scripts/import-legacy.ts legacy/SOUL-1.json

# Tạo tài khoản quản trị đầu tiên
node --env-file=.env.local scripts/create-user.ts <email> <mật-khẩu> "<Họ tên>" admin
```

## Database

- Schema, phân quyền (RLS), trigger lịch sử: `supabase/migrations/`. Áp lên cloud: `supabase db push`.
- Edge Function quản lý tài khoản: `supabase functions deploy admin-users --use-api`.
- Cấu hình Auth (tắt tự đăng ký): `supabase/config.toml` → `supabase config push`.

## Sao lưu tự động

1. Đưa repo lên GitHub (để private: repo có `legacy/` trong `.gitignore`, dữ liệu thật không lên).
2. Supabase Dashboard → **Connect** → chép chuỗi **Session pooler**, thay `[YOUR-PASSWORD]`.
3. `gh secret set SUPABASE_DB_URL` rồi dán chuỗi đó.
4. Actions → **Sao lưu database** → Run workflow để thử. Sau đó chạy mỗi đêm 1:00, file giữ 90 ngày.

## Deploy

```bash
vercel deploy --prod
```

Biến môi trường trên Vercel chỉ cần `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY`.
