/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
// Quản lý tài khoản — admin (toàn hệ thống) và branch_admin (chỉ nhân viên/quản lý/giáo viên thuộc chi nhánh của mình) gọi được.
// Hành động: create, update (họ tên / vai trò / khoá-mở / chi nhánh / giáo viên), reset_password.
// Không gửi email (Supabase free không có SMTP riêng): quản trị đặt mật khẩu ban đầu rồi báo trực tiếp.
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

const ROLES = new Set(["admin", "branch_admin", "manager", "staff", "teacher"])
const BRANCH_ADMIN_ROLES = new Set(["manager", "staff", "teacher"])
const parseRole = (v: unknown): string | null => (typeof v === "string" && ROLES.has(v) ? v : null)

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "")
  if (!token) return json({ error: "Chưa đăng nhập" }, 401)
  const { data: who, error: whoErr } = await admin.auth.getUser(token)
  if (whoErr || !who.user) return json({ error: "Phiên đăng nhập không hợp lệ" }, 401)
  const { data: me } = await admin.from("profiles").select("role, active, branch_ids").eq("id", who.user.id).single()
  const isSuperAdmin = me?.role === "admin"
  const isBranchAdmin = me?.role === "branch_admin"
  if (!me || !me.active || (!isSuperAdmin && !isBranchAdmin)) {
    return json({ error: "Chỉ quản trị viên được làm việc này" }, 403)
  }
  const myBranches = new Set<string>(Array.isArray(me.branch_ids) ? (me.branch_ids as string[]) : [])

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: "Dữ liệu gửi lên không hợp lệ" }, 400)
  }
  const action = String(body.action ?? "")

  /** Không cho tự khoá / tự hạ quyền nếu là quản trị viên tối cao (role = admin) cuối cùng. */
  const wouldRemoveLastAdmin = async (id: string) => {
    const { data } = await admin.from("profiles").select("id").eq("role", "admin").eq("active", true)
    return (data ?? []).length <= 1 && (data ?? [])[0]?.id === id
  }

  if (action === "create") {
    const email = String(body.email ?? "").trim().toLowerCase()
    const password = String(body.password ?? "")
    const fullName = String(body.full_name ?? "").trim()
    if (body.role !== undefined && !parseRole(body.role)) return json({ error: "Vai trò không hợp lệ" }, 400)
    const role = parseRole(body.role) ?? "staff"
    if (isBranchAdmin && !BRANCH_ADMIN_ROLES.has(role)) {
      return json({ error: "Quản trị chi nhánh chỉ tạo được tài khoản Nhân viên, Quản lý hoặc Giáo viên" }, 403)
    }
    const branchIds = Array.isArray(body.branch_ids) ? [...new Set((body.branch_ids as unknown[]).map(String).filter(Boolean))] : []
    const rawTeacherId = typeof body.teacher_id === "string" ? body.teacher_id.trim() : ""
    const teacherId = role === "teacher" ? (rawTeacherId || null) : null
    if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: "Email không hợp lệ" }, 400)
    if (role !== "admin" && !branchIds.length) return json({ error: "Chọn ít nhất một chi nhánh" }, 400)
    if (isBranchAdmin && branchIds.some((b) => !myBranches.has(b))) {
      return json({ error: "Chỉ được giao các chi nhánh bạn quản lý" }, 403)
    }
    if (role === "teacher") {
      if (!teacherId) return json({ error: "Chọn giáo viên gắn với tài khoản" }, 400)
      const { data: tRow } = await admin.from("teachers").select("id, branch_id").eq("id", teacherId).is("deleted_at", null).maybeSingle()
      if (!tRow) return json({ error: "Giáo viên không tồn tại" }, 400)
      if (isBranchAdmin && !myBranches.has(String(tRow.branch_id))) {
        return json({ error: "Giáo viên không thuộc chi nhánh bạn quản lý" }, 403)
      }
    }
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
    // Trigger tạo profile có thể chạy trước khi app_metadata được ghi: đặt vai trò, họ tên, giáo viên trực tiếp.
    const { error: profErr } = await admin
      .from("profiles")
      .update({ role, full_name: fullName, email, branch_ids: branchIds, teacher_id: teacherId })
      .eq("id", data.user.id)
    if (profErr) return json({ error: profErr.message }, 400)
    return json({ id: data.user.id })
  }

  const id = String(body.id ?? "")
  if (!id) return json({ error: "Thiếu tài khoản" }, 400)

  const { data: target } = await admin.from("profiles").select("id, role, branch_ids, teacher_id").eq("id", id).maybeSingle()
  if (!target) return json({ error: "Không tìm thấy tài khoản" }, 404)
  const targetBranches = Array.isArray(target.branch_ids) ? (target.branch_ids as string[]) : []

  if (isBranchAdmin) {
    if (!BRANCH_ADMIN_ROLES.has(String(target.role))) {
      return json({ error: "Không có quyền thao tác tài khoản quản trị" }, 403)
    }
    if (!targetBranches.some((b) => myBranches.has(b))) {
      return json({ error: "Tài khoản không thuộc chi nhánh bạn quản lý" }, 403)
    }
  }

  if (action === "update") {
    const patch: Record<string, unknown> = {}
    if (typeof body.full_name === "string") patch.full_name = body.full_name.trim()
    if (body.role !== undefined) {
      const r = parseRole(body.role)
      if (!r) return json({ error: "Vai trò không hợp lệ" }, 400)
      if (isBranchAdmin && !BRANCH_ADMIN_ROLES.has(r)) {
        return json({ error: "Quản trị chi nhánh chỉ đặt được vai trò Nhân viên, Quản lý hoặc Giáo viên" }, 403)
      }
      patch.role = r
    }
    const effectiveRole = (patch.role as string | undefined) ?? String(target.role)
    if (typeof body.active === "boolean") patch.active = body.active
    if (Array.isArray(body.branch_ids)) {
      const reqBranches = [...new Set((body.branch_ids as unknown[]).map(String).filter(Boolean))]
      if (isBranchAdmin) {
        if (reqBranches.some((b) => !myBranches.has(b))) {
          return json({ error: "Chỉ được giao các chi nhánh bạn quản lý" }, 403)
        }
        // Giữ nguyên các chi nhánh ngoài phạm vi nếu tài khoản được giao nhiều chi nhánh.
        const outside = targetBranches.filter((b) => !myBranches.has(b))
        const merged = [...new Set([...outside, ...reqBranches])]
        if (!reqBranches.length && !outside.length) return json({ error: "Chọn ít nhất một chi nhánh" }, 400)
        patch.branch_ids = merged
      } else {
        patch.branch_ids = reqBranches
      }
    }
    if (effectiveRole !== "teacher") {
      if (patch.role || "teacher_id" in body) patch.teacher_id = null
    } else if ("teacher_id" in body) {
      patch.teacher_id = typeof body.teacher_id === "string" && body.teacher_id.trim() ? body.teacher_id.trim() : null
    }
    if (((typeof patch.role === "string" && patch.role !== "admin") || patch.active === false) && (await wouldRemoveLastAdmin(id))) {
      return json({ error: "Cần giữ ít nhất một quản trị viên đang hoạt động" }, 400)
    }
    if (effectiveRole !== "admin" && Array.isArray(patch.branch_ids) && !(patch.branch_ids as string[]).length) {
      return json({ error: "Chọn ít nhất một chi nhánh" }, 400)
    }
    if (effectiveRole === "teacher") {
      const tid = "teacher_id" in patch ? patch.teacher_id : target.teacher_id
      if (!tid) return json({ error: "Chọn giáo viên gắn với tài khoản" }, 400)
      if ("teacher_id" in patch) {
        const { data: tRow } = await admin.from("teachers").select("id, branch_id").eq("id", String(tid)).maybeSingle()
        if (!tRow) return json({ error: "Giáo viên không tồn tại" }, 400)
        if (isBranchAdmin && !myBranches.has(String(tRow.branch_id))) {
          return json({ error: "Giáo viên không thuộc chi nhánh bạn quản lý" }, 403)
        }
      }
    }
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
