// Quản lý tài khoản — chỉ admin đang hoạt động gọi được.
// Hành động: create, update (họ tên / vai trò / khoá-mở), reset_password.
// Không gửi email (Supabase free không có SMTP riêng): admin đặt mật khẩu ban đầu rồi báo cho nhân viên.
import { createClient } from "npm:@supabase/supabase-js@2"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } })

const url = Deno.env.get("SUPABASE_URL")!
const serviceKey =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  (JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as Record<string, string>).default
const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "")
  if (!token) return json({ error: "Chưa đăng nhập" }, 401)
  const { data: who, error: whoErr } = await admin.auth.getUser(token)
  if (whoErr || !who.user) return json({ error: "Phiên đăng nhập không hợp lệ" }, 401)
  const { data: me } = await admin.from("profiles").select("role, active").eq("id", who.user.id).single()
  if (!me || !me.active || me.role !== "admin") return json({ error: "Chỉ quản trị viên được làm việc này" }, 403)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: "Dữ liệu gửi lên không hợp lệ" }, 400)
  }
  const action = String(body.action ?? "")

  /** Không cho tự khoá / tự hạ quyền nếu là admin cuối cùng. */
  const wouldRemoveLastAdmin = async (id: string) => {
    const { data } = await admin.from("profiles").select("id").eq("role", "admin").eq("active", true)
    return (data ?? []).length <= 1 && (data ?? [])[0]?.id === id
  }

  if (action === "create") {
    const email = String(body.email ?? "").trim().toLowerCase()
    const password = String(body.password ?? "")
    const fullName = String(body.full_name ?? "").trim()
    const role = body.role === "admin" ? "admin" : "staff"
    const branchIds = Array.isArray(body.branch_ids) ? (body.branch_ids as unknown[]).map(String) : []
    if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: "Email không hợp lệ" }, 400)
    if (role === "staff" && !branchIds.length) return json({ error: "Chọn ít nhất một chi nhánh cho nhân viên" }, 400)
    if (password.length < 8) return json({ error: "Mật khẩu cần ít nhất 8 ký tự" }, 400)
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
      app_metadata: { role },
    })
    if (error) {
      const msg = /already/i.test(error.message) ? "Email này đã có tài khoản" : error.message
      return json({ error: msg }, 400)
    }
    // Trigger tạo profile có thể chạy trước khi app_metadata được ghi: đặt vai trò, họ tên trực tiếp.
    await admin.from("profiles").update({ role, full_name: fullName, email, branch_ids: branchIds }).eq("id", data.user.id)
    return json({ id: data.user.id })
  }

  const id = String(body.id ?? "")
  if (!id) return json({ error: "Thiếu tài khoản" }, 400)

  if (action === "update") {
    const patch: Record<string, unknown> = {}
    if (typeof body.full_name === "string") patch.full_name = body.full_name.trim()
    if (body.role === "admin" || body.role === "staff") patch.role = body.role
    if (typeof body.active === "boolean") patch.active = body.active
    if (Array.isArray(body.branch_ids)) patch.branch_ids = (body.branch_ids as unknown[]).map(String)
    if ((patch.role === "staff" || patch.active === false) && (await wouldRemoveLastAdmin(id)))
      return json({ error: "Cần giữ ít nhất một quản trị viên đang hoạt động" }, 400)
    if (typeof body.email === "string" && body.email.trim()) {
      const email = body.email.trim().toLowerCase()
      if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: "Email không hợp lệ" }, 400)
      const { error: emErr } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true })
      if (emErr) return json({ error: /already/i.test(emErr.message) ? "Email này đã có tài khoản" : emErr.message }, 400)
      patch.email = email
    }
    const { error } = await admin.from("profiles").update(patch).eq("id", id)
    if (error) return json({ error: error.message }, 400)
    if (typeof patch.active === "boolean") {
      // Khoá: chặn đăng nhập ở tầng Auth, không chỉ ở RLS.
      const { error: banErr } = await admin.auth.admin.updateUserById(id, {
        ban_duration: patch.active ? "none" : "876000h",
      })
      if (banErr) return json({ error: banErr.message }, 400)
    }
    if (patch.role) await admin.auth.admin.updateUserById(id, { app_metadata: { role: patch.role } })
    return json({ ok: true })
  }

  if (action === "reset_password") {
    const password = String(body.password ?? "")
    if (password.length < 8) return json({ error: "Mật khẩu cần ít nhất 8 ký tự" }, 400)
    const { error } = await admin.auth.admin.updateUserById(id, { password })
    if (error) return json({ error: error.message }, 400)
    return json({ ok: true })
  }

  return json({ error: "Hành động không hợp lệ" }, 400)
})
