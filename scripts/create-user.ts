/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Tạo tài khoản (dùng để tạo admin đầu tiên; sau đó admin tạo tài khoản trong app).
   Chạy: node --env-file=.env.local scripts/create-user.ts <email> <mật-khẩu> "<Họ tên>" [admin|branch_admin|manager|staff|teacher] [chi-nhánh,chi-nhánh…]
   Các vai trò ngoài admin cần ít nhất một chi nhánh (mặc định cn1). */
import { createClient } from "@supabase/supabase-js"

const ROLES = new Set(["admin", "branch_admin", "manager", "staff", "teacher"])
const [email, password, fullName = "", role = "admin", branches = "cn1"] = process.argv.slice(2)
const branchIds = branches.split(",").map((x) => x.trim()).filter(Boolean)
if (!email || !password || !ROLES.has(role))
  throw new Error('Cách dùng: create-user.ts <email> <mật-khẩu> "<Họ tên>" [admin|branch_admin|manager|staff|teacher] [chi-nhánh,chi-nhánh…]')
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
const { error: pe } = await db.from("profiles").update({ role, full_name: fullName, branch_ids: branchIds }).eq("id", data.user.id)
if (pe) throw pe
console.log(`Đã tạo ${role}: ${data.user.email} (${data.user.id})`)
