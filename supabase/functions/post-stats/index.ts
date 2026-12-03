/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
// Lấy lượt xem / tương tác của một bài đăng marketing (bản v8-1: getStats / refPost).
// Khoá YouTube API và URL dịch vụ trung gian nằm ở bảng `integrations` (chỉ quản trị viên đọc được),
// hàm này đọc bằng service role nên khoá không bao giờ lộ ra trình duyệt.
// POST { post_id } → bài đăng đã cập nhật, hoặc { error: "not_configured" } khi chưa cài gì để đọc số liệu.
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

/** Nhận diện nền tảng từ link (detPlat của v8-1). */
function detectPlatform(u: string) {
  const s = u.toLowerCase()
  if (/youtu\.?be/.test(s)) return "YouTube"
  if (/tiktok\./.test(s)) return "TikTok"
  if (/facebook\.|fb\.watch|fb\.com/.test(s)) return "Facebook"
  if (/threads\.(net|com)/.test(s)) return "Threads"
  if (/instagram\./.test(s)) return "Instagram"
  if (/zalo\./.test(s)) return "Zalo"
  return "Website"
}
const youtubeId = (u: string) => u.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/)?.[1] ?? ""

class NotConfigured extends Error {}

type Integ = { youtube_api_key?: string; stats_url?: string; socialapis_token?: string; socialapis_month?: string; socialapis_calls?: number; socialapis_limit?: number }
type Stats = { views?: number; inter?: number; title?: string }

/** Id video Facebook từ link (/videos/ID, /reel/ID, watch?v=ID) — để lấy thêm lượt xem. */
const fbVideoId = (u: string) => u.match(/(?:\/videos\/(?:[^/?#]+\/)?|\/reel\/|[?&]v=)(\d{6,})/)?.[1] ?? ""

/** Gọi SocialAPIs, đếm lượt theo tháng (gói miễn phí 200 lượt) — gần hết thì dừng. */
async function socialapis(integ: Integ, path: string) {
  const month = new Date().toISOString().slice(0, 7)
  const used = integ.socialapis_month === month ? Number(integ.socialapis_calls) || 0 : 0
  const limit = Number(integ.socialapis_limit) || 195
  if (used >= limit) throw new Error(`SocialAPIs: đã dùng ${used}/${limit} lượt tháng này — gõ tay hoặc chờ tháng sau`)
  const res = await fetch(`https://api.socialapis.io${path}`, { headers: { "x-api-token": String(integ.socialapis_token), "Content-Type": "application/json" } })
  // Lượt trả dữ liệu mới bị tính; lỗi 4xx/5xx không tính
  if (res.ok) {
    integ.socialapis_month = month
    integ.socialapis_calls = used + 1
    await admin.from("integrations").update({ socialapis_month: month, socialapis_calls: used + 1 }).eq("id", 1)
  }
  const j = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error("SocialAPIs: token không hợp lệ — kiểm tra ở Cài đặt")
    if (res.status === 402 || res.status === 429) throw new Error("SocialAPIs: hết lượt gọi — gõ tay hoặc chờ tháng sau")
    throw new Error(`SocialAPIs trả lỗi ${res.status}${j?.message ? `: ${j.message}` : ""}`)
  }
  return j as unknown
}

/** "1,234" · "1.2K" · 85 → số */
const n = (x: unknown) => {
  if (typeof x === "number") return x
  const t = String(x ?? "").trim()
  const k = t.match(/^([\d.,]+)\s*([KkMm])$/)
  if (k) return Math.round(Number(k[1].replace(",", ".")) * (k[2].toLowerCase() === "m" ? 1e6 : 1e3))
  return Number(t.replace(/[^\d]/g, "")) || 0
}

type FbPost = {
  details?: { comments_count?: unknown; share_count?: unknown; play_count?: unknown }
  reactions?: Record<string, unknown>
  values?: { text?: string; is_media?: string }
}

function pickFb(raw: unknown): FbPost | undefined {
  const isPost = (o: unknown): o is FbPost => !!o && typeof o === "object" && ("details" in o || "reactions" in o)
  if (isPost(raw)) return raw
  if (Array.isArray(raw)) return raw.find(isPost)
  if (raw && typeof raw === "object") return Object.values(raw).find(isPost)
  return undefined
}

async function facebookStats(link: string, integ: Integ): Promise<Stats> {
  // Thực tế API trả {"0": {...}}; tài liệu ghi object; đọc được cả object, mảng và {"0": …}
  const d = pickFb(await socialapis(integ, `/facebook/posts/details?link=${encodeURIComponent(link)}`))
  if (!d) throw new Error("SocialAPIs: không tìm thấy bài (bài riêng tư hoặc link sai?)")
  const r = d.reactions ?? {}
  const reactions = r.total_reaction_count != null ? n(r.total_reaction_count) : Object.entries(r).reduce<number>((a, [k, x]) => (k === "total_reaction_count" ? a : a + n(x)), 0)
  const inter = reactions + n(d.details?.comments_count) + n(d.details?.share_count)
  let views: number | undefined = d.details?.play_count != null ? n(d.details.play_count) : undefined
  const vid = fbVideoId(link)
  if (views == null && vid) {
    try {
      const v = (await socialapis(integ, `/facebook/posts/video?video_id=${vid}`)) as { feedback_details?: { video_views?: unknown } } | { feedback_details?: { video_views?: unknown } }[]
      const vv = (Array.isArray(v) ? v[0] : v && typeof v === "object" && "0" in v ? (v as Record<string, unknown>)["0"] : v) as { feedback_details?: { video_views?: unknown } } | undefined
      if (vv?.feedback_details?.video_views != null) views = n(vv.feedback_details.video_views)
    } catch {
      /* lượt xem video không bắt buộc */
    }
  }
  const text = String(d.values?.text ?? "").trim().split("\n")[0].trim()
  return { views, inter, title: text ? text.slice(0, 120) : undefined }
}

async function getStats(link: string, integ: Integ): Promise<Stats> {
  const ytKey = String(integ.youtube_api_key ?? "").trim()
  const statsUrl = String(integ.stats_url ?? "").trim()
  const platform = detectPlatform(link)
  if (platform === "YouTube" && ytKey) {
    const id = youtubeId(link)
    if (!id) throw new Error("Link YouTube không hợp lệ")
    const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${id}&key=${encodeURIComponent(ytKey)}`)
    const j = await res.json()
    const it = (j.items ?? [])[0]
    if (!it) throw new Error(j.error?.message ? `YouTube: ${j.error.message}` : "Không tìm thấy video")
    const st = it.statistics ?? {}
    return { views: Number(st.viewCount) || 0, inter: (Number(st.likeCount) || 0) + (Number(st.commentCount) || 0), title: it.snippet?.title }
  }
  if (platform === "Facebook" && String(integ.socialapis_token ?? "").trim()) return facebookStats(link, integ)
  if (statsUrl) {
    const res = await fetch(`${statsUrl}${statsUrl.includes("?") ? "&" : "?"}url=${encodeURIComponent(link)}`)
    if (!res.ok) throw new Error(`Dịch vụ lấy số liệu trả lỗi ${res.status}`)
    const j = await res.json()
    const inter = j.interactions != null ? Number(j.interactions) : (Number(j.likes) || 0) + (Number(j.comments) || 0) + (Number(j.shares) || 0)
    return { views: j.views != null ? Number(j.views) || 0 : undefined, inter, title: j.title ? String(j.title) : undefined }
  }
  if (!ytKey && !integ.socialapis_token) throw new NotConfigured()
  if (platform === "YouTube") throw new NotConfigured()
  if (platform === "Facebook") throw new Error("Facebook: cần token SocialAPIs ở Cài đặt (miễn phí 200 lượt/tháng) — hoặc gõ tay")
  throw new Error(`${platform} không cho đọc số liệu tự động — gõ tay số liệu`)
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "")
  if (!token) return json({ error: "Chưa đăng nhập" }, 401)
  const { data: who, error: whoErr } = await admin.auth.getUser(token)
  if (whoErr || !who.user) return json({ error: "Phiên đăng nhập không hợp lệ" }, 401)
  const { data: me } = await admin.from("profiles").select("role, active, branch_ids").eq("id", who.user.id).single()
  if (!me || !me.active) return json({ error: "Tài khoản không hoạt động" }, 403)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: "Dữ liệu gửi lên không hợp lệ" }, 400)
  }
  const postId = String(body.post_id ?? "")
  if (!postId) return json({ error: "Thiếu bài đăng" }, 400)

  const { data: post } = await admin.from("posts").select("*").eq("id", postId).single()
  if (!post) return json({ error: "Không tìm thấy bài đăng" }, 404)
  if (me.role !== "admin" && !(me.branch_ids ?? []).includes(post.branch_id)) return json({ error: "Không có quyền với chi nhánh này" }, 403)
  if (!post.link) return json({ error: "Bài đăng chưa có link" }, 400)

  const { data: integRow } = await admin
    .from("integrations")
    .select("youtube_api_key, stats_url, socialapis_token, socialapis_month, socialapis_calls, socialapis_limit")
    .eq("id", 1)
    .single()
  const integ = (integRow ?? {}) as Integ

  // Tự cập nhật (không phải bấm tay): bài Facebook qua SocialAPIs tối đa 1 lần/ngày để giữ hạn mức miễn phí
  const auto = body.auto === true
  if (auto && detectPlatform(String(post.link)) === "Facebook" && post.stats_updated_at && Date.now() - Date.parse(post.stats_updated_at) < 20 * 3600e3) {
    return json({ post, skipped: true })
  }

  let patch: Record<string, unknown>
  try {
    const r = await getStats(String(post.link), integ)
    const views = r.views != null ? r.views : Number(post.views) || 0
    const inter = r.inter != null ? r.inter : Number(post.interactions) || 0
    const now = new Date().toISOString()
    const hist = Array.isArray(post.stats_history) ? post.stats_history : []
    hist.push({ t: now, v: views, i: inter })
    while (hist.length > 120) hist.shift()
    patch = { views, interactions: inter, stats_updated_at: now, stats_error: "", stats_history: hist }
    if (r.title && !post.title) patch.title = r.title
  } catch (e) {
    if (e instanceof NotConfigured) return json({ error: "not_configured" })
    patch = { stats_error: String((e as Error).message ?? e).slice(0, 300) }
  }

  const { data: updated, error } = await admin.from("posts").update(patch).eq("id", postId).select().single()
  if (error) return json({ error: error.message }, 400)
  return json({ post: updated })
})
