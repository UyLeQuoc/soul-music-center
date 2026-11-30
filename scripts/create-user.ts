/* Tạo tài khoản (dùng để tạo admin đầu tiên; sau đó admin tạo tài khoản trong app).
   Chạy: node --env-file=.env.local scripts/create-user.ts <email> <mật-khẩu> "<Họ tên>" [admin|staff] */
import { createClient } from "@supabase/supabase-js"

const [email, password, fullName = "", role = "admin"] = process.argv.slice(2)
if (!email || !password) throw new Error('Cách dùng: create-user.ts <email> <mật-khẩu> "<Họ tên>" [admin|staff]')
const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) throw new Error("Thiếu SUPABASE_URL / SUPABASE_SECRET_KEY trong .env.local")

const db = createClient(url, key, { auth: { persistSession: false } })
const { data, error } = await db.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
  app_metadata: { role },
})
if (error) throw error
// app_metadata có thể được ghi sau trigger tạo profile: đặt vai trò trực tiếp cho chắc.
const { error: pe } = await db.from("profiles").update({ role, full_name: fullName }).eq("id", data.user.id)
if (pe) throw pe
console.log(`Đã tạo ${role}: ${data.user.email} (${data.user.id})`)
