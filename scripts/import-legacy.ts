/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Nhập file sao lưu JSON của app HTML cũ vào Supabase (ghi đè theo id, chạy lại nhiều lần không trùng).
   Chạy: node --env-file=.env.local scripts/import-legacy.ts [đường-dẫn.json] [mã-chi-nhánh, mặc định cn1]
   Cần SUPABASE_URL + SUPABASE_SECRET_KEY trong .env.local (không commit). */
import { readFileSync } from "node:fs"
import { createClient } from "@supabase/supabase-js"
import { IMPORT_ORDER, fromLegacy } from "../src/lib/legacy.ts"

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) throw new Error("Thiếu SUPABASE_URL / SUPABASE_SECRET_KEY trong .env.local")

const file = process.argv[2] ?? "legacy/SOUL-1.json"
const branch = process.argv[3] ?? "cn1"
const data = fromLegacy(JSON.parse(readFileSync(file, "utf8")))
const db = createClient(url, key, { auth: { persistSession: false } })

const { error: se } = await db.from("settings").update(data.settings).eq("branch_id", branch)
if (se) throw se

const keyCols: Record<string, string> = {
  attendance_sessions: "session_date,class_id",
  staff_rates: "staff_id",
  payee_accounts: "person_type,person_id",
  attendance_marks: "session_date,class_id,student_id",
}
for (const [table, field] of IMPORT_ORDER) {
  const rows = data[field] as unknown[]
  if (!rows.length) {
    console.log(`${table}: 0`)
    continue
  }
  const withBranch = (rows as object[]).map((r) => ({ ...r, branch_id: branch }))
  const { error } = await db.from(table).upsert(withBranch, { onConflict: keyCols[table] ?? "id" })
  if (error) throw new Error(`${table}: ${error.message}`)
  console.log(`${table}: ${rows.length}`)
}
if (data.fixed.length) console.log("\nĐã tự sửa:\n- " + data.fixed.join("\n- "))
if (data.skipped.length) console.log("\nBỏ qua (trỏ tới dữ liệu đã xoá từ trước):\n- " + data.skipped.join("\n- "))
