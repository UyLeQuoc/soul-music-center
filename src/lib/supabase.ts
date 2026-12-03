/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
import { createClient } from "@supabase/supabase-js"

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string
if (!url || !key) throw new Error("Thiếu VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY")

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true },
})

/** Lỗi Supabase → câu tiếng Việt cho toast. */
export function errorText(e: unknown): string {
  const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e)
  if (/row-level security|permission denied|42501/i.test(msg)) return "Tài khoản của bạn không có quyền làm việc này"
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return "Mất kết nối mạng, chưa lưu được. Thử lại sau."
  if (/Invalid login credentials/i.test(msg)) return "Email hoặc mật khẩu không đúng"
  if (/User is banned/i.test(msg)) return "Tài khoản này đã bị khoá. Liên hệ quản trị viên."
  if (/duplicate key/i.test(msg)) return "Dữ liệu bị trùng"
  return msg
}
