<!-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE. -->

# Hướng dẫn chạy SOUL MUSIC CENTER trên Windows

Dành cho máy Windows 10 hoặc 11 **chưa cài gì**: chưa có Node.js, Git hay bất cứ công cụ lập trình nào.
Làm lần lượt từng bước, không cần biết lập trình. Mất khoảng 30–45 phút cho lần đầu.

> Giấy phép: code chỉ được dùng cho mục đích học tập và đánh giá, không dùng thương mại. Xem file `LICENSE`.

## Cách nhanh (khuyên dùng cho người mới)

Chỉ cần làm 3 việc, không phải gõ lệnh:

1. Cài **Node.js** (bản LTS) từ https://nodejs.org (Bước 1 bên dưới).
2. Tải mã nguồn dạng ZIP, giải nén ra màn hình nền (Bước 3, Cách B).
3. Tạo dự án Supabase và chép 3 thông tin (Bước 5), rồi **bấm đúp `CAI-DAT.bat`** và làm theo màn hình.

Từ lần sau chỉ cần **bấm đúp `CHAY-APP.bat`**. Có bản PDF hướng dẫn từng bước kèm hình ảnh, xin người hỗ trợ gửi.

Phần còn lại của file này là cách làm thủ công bằng dòng lệnh, dành cho ai quen dùng PowerShell.

---

## Bạn cần chuẩn bị

- Máy Windows có internet, trống khoảng 2 GB.
- Một địa chỉ email để tạo tài khoản **Supabase** (miễn phí). App lưu dữ liệu và đăng nhập trên Supabase, nên
  bắt buộc phải có một dự án Supabase của riêng bạn.

---

## Bước 1. Cài Node.js

1. Vào https://nodejs.org và bấm nút tải bản **LTS** (bản màu xanh, ghi "Recommended for most users").
2. Mở file vừa tải, bấm **Next** liên tục, giữ nguyên mọi lựa chọn, bấm **Install**, rồi **Finish**.
3. **Đóng hết cửa sổ cũ rồi mở lại** ở bước kế tiếp, để máy nhận Node.js.

Cần Node.js **22.18 trở lên**. Bản LTS mới nhất đều đạt yêu cầu này.

## Bước 2. Mở PowerShell

Bấm nút **Start** (biểu tượng Windows), gõ `PowerShell`, bấm **Windows PowerShell**. Cửa sổ nền xanh hoặc đen hiện ra.
Mọi lệnh dưới đây gõ vào cửa sổ này rồi bấm **Enter**.

Kiểm tra Node.js đã cài:

```powershell
node -v
```

Phải hiện một số dạng `v24.x.x` hoặc `v22.x.x`. Nếu báo "not recognized", đóng PowerShell, mở lại, nếu vẫn lỗi thì
cài lại Node.js ở bước 1.

## Bước 3. Tải mã nguồn về máy

**Cách A, dùng Git (khuyên dùng):**

1. Vào https://git-scm.com/download/win, tải và cài, bấm **Next** liên tục.
2. Đóng PowerShell, mở lại, rồi gõ:

```powershell
cd $HOME\Desktop
git clone https://github.com/UyLeQuoc/soul-music-center.git
cd soul-music-center
```

**Cách B, không cần Git:**

1. Vào https://github.com/UyLeQuoc/soul-music-center, bấm nút xanh **Code**, chọn **Download ZIP**.
2. Giải nén ra màn hình nền, bạn sẽ có thư mục `soul-music-center-main`.
3. Trong PowerShell gõ:

```powershell
cd $HOME\Desktop\soul-music-center-main
```

## Bước 4. Cài pnpm và các thư viện

```powershell
npm install -g pnpm
pnpm install
```

Lệnh thứ hai chạy vài phút, đợi tới khi hiện lại dấu nhắc lệnh.

**Nếu PowerShell báo lỗi** `pnpm.ps1 cannot be loaded because running scripts is disabled`, gõ lệnh sau, trả lời
`Y` rồi chạy lại lệnh vừa lỗi:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## Bước 5. Tạo dự án Supabase

1. Vào https://supabase.com, bấm **Start your project** và đăng ký bằng email hoặc GitHub.
2. Bấm **New project**. Đặt tên tùy ý (ví dụ `soul`), chọn vùng gần Việt Nam (ví dụ **Singapore**).
3. Ô **Database Password**: bấm tạo mật khẩu mạnh, **chép lưu lại ngay**. Bước sau cần dùng.
4. Bấm **Create new project**, đợi 1–2 phút cho dự án sẵn sàng.
5. Chép lại 4 thứ sau (để dành cho bước 6):

| Cần chép | Lấy ở đâu |
| --- | --- |
| **Project URL** (dạng `https://abcdefgh.supabase.co`) | Project Settings → **API** (hoặc nút **Connect** ở đầu trang) |
| **Publishable key** | Project Settings → **API Keys** |
| **Secret key** | Project Settings → **API Keys**, bấm hiện để chép |
| **Project ID** (chuỗi chữ trước `.supabase.co`, ví dụ `abcdefgh`) | Có trong Project URL |

Cùng với mật khẩu database ở bước 3, bạn cần đủ 5 thứ.

## Bước 6. Điền khóa vào file cấu hình

Trong PowerShell (vẫn đang ở thư mục dự án):

```powershell
copy .env.example .env.local
notepad .env.local
```

Notepad mở ra, điền các giá trị ngay sau dấu `=`, **không có dấu ngoặc kép và không có khoảng trắng**:

```
VITE_SUPABASE_URL=https://abcdefgh.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>

SUPABASE_URL=https://abcdefgh.supabase.co
SUPABASE_SECRET_KEY=<secret key>
SUPABASE_DB_PASSWORD=<mật khẩu database ở bước 5>
```

Bấm **Ctrl + S** để lưu rồi đóng Notepad.

> **Giữ bí mật** secret key và mật khẩu database. Không gửi file `.env.local` cho ai, không đăng lên mạng.
> File này đã được chặn không cho đưa lên GitHub.

## Bước 7. Tạo bảng dữ liệu trên Supabase

Gõ lần lượt các lệnh sau. Thay `abcdefgh` bằng **Project ID** của bạn.

```powershell
npx supabase login
```

Trình duyệt mở ra, bấm đồng ý. Quay lại PowerShell, rồi gõ:

```powershell
npx supabase link --project-ref abcdefgh
```

Nó hỏi mật khẩu database thì dán mật khẩu ở bước 5 (khi dán sẽ không thấy ký tự nào hiện ra, đó là bình thường), bấm Enter.

```powershell
npx supabase db push
```

Nó hỏi `Do you want to push these migrations?`, gõ `Y` rồi Enter. Lệnh này tạo toàn bộ bảng, phân quyền và dữ liệu mẫu cho
chi nhánh đầu tiên.

```powershell
npx supabase functions deploy admin-users --use-api
```

Lệnh này đưa chức năng quản lý tài khoản lên Supabase.

**Tắt cho người lạ tự đăng ký** (nên làm): trong Supabase vào **Authentication → Sign In / Providers**, tắt
**Allow new users to sign up**, rồi lưu.

## Bước 8. Tạo tài khoản quản trị đầu tiên

Thay email, mật khẩu và họ tên bằng của bạn. Mật khẩu từ 8 ký tự trở lên.

```powershell
node --env-file=.env.local scripts/create-user.ts email@cua-ban.com MatKhau12345 "Nguyễn Văn A" admin
```

Thấy thông báo tạo thành công là xong. Tài khoản này có quyền cao nhất. Các tài khoản khác bạn tạo ngay trong app, ở mục
**Tài khoản**.

## Bước 9. Chạy app

```powershell
pnpm dev
```

Khi hiện dòng `Local: http://localhost:5173/`, mở trình duyệt vào địa chỉ đó, đăng nhập bằng email và mật khẩu ở bước 8.

- **Dừng app:** bấm **Ctrl + C** trong PowerShell.
- **Lần sau chạy lại:** mở PowerShell, gõ `cd $HOME\Desktop\soul-music-center` (hoặc `soul-music-center-main`) rồi `pnpm dev`.
  Không cần làm lại các bước trước.

---

## Gặp lỗi thì làm gì

| Thông báo | Cách xử lý |
| --- | --- |
| `'node' is not recognized` | Đóng PowerShell, mở lại. Vẫn lỗi thì cài lại Node.js (bước 1). |
| `pnpm.ps1 cannot be loaded...` | Gõ `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, trả lời `Y` (bước 4). |
| `Unknown file extension ".ts"` khi tạo tài khoản | Node.js quá cũ. Cài lại bản LTS mới nhất rồi chạy lại. |
| `Thiếu SUPABASE_URL / SUPABASE_SECRET_KEY` | File `.env.local` chưa lưu hoặc điền thiếu, kiểm tra lại bước 6. |
| `Invalid API key` hoặc trang trắng, báo lỗi đăng nhập | Chép nhầm khóa. Mở `.env.local`, chép lại cho đúng, rồi chạy lại `pnpm dev`. |
| `password authentication failed` ở bước 7 | Sai mật khẩu database. Trong Supabase: Project Settings → Database → **Reset database password**. |
| `Port 5173 is already in use` | Đang có một cửa sổ khác chạy app. Đóng nó hoặc tắt hết PowerShell rồi chạy lại. |
| Đăng nhập được nhưng báo "không có quyền" | Tài khoản chưa có vai trò. Tạo lại bằng lệnh ở bước 8 với `admin` ở cuối. |

## Lưu ý quan trọng

- Dữ liệu nằm trên **Supabase của bạn**, không phải trên máy. Chạy `pnpm dev` ở máy nào cũng thấy cùng dữ liệu nếu dùng chung
  `.env.local`.
- Trong lúc thử nghiệm, nên dùng **một dự án Supabase riêng**, đừng dùng chung với dữ liệu thật của trung tâm.
- Dữ liệu mẫu ban đầu chỉ có một chi nhánh "Chi nhánh 1", chưa có học viên hay lớp nào. Bạn tự nhập trong app.
- Đưa app lên mạng cho cả trung tâm dùng cần thêm bước triển khai (ví dụ Vercel), nằm ngoài hướng dẫn này.
