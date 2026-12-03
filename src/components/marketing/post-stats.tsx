/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Tự lấy lượt xem / tương tác của bài đăng (v8-1: detPlat, refPost, refAll, autoRef, updCell).
   Gọi Edge Function `post-stats` (khoá API nằm phía server). Kết quả về qua realtime, ở đây chỉ nạp lại bảng posts cho chắc. */
import { useCallback, useEffect, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { num, shiftDate, today, vd } from "@/lib/format"
import { errorText, supabase } from "@/lib/supabase"
import type { Post } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Nhận diện nền tảng từ link. Không nhận ra thì "Website". */
export function detectPlatform(link: string) {
  const s = link.toLowerCase()
  if (/youtu\.?be/.test(s)) return "YouTube"
  if (/tiktok\./.test(s)) return "TikTok"
  if (/facebook\.|fb\.watch|fb\.com/.test(s)) return "Facebook"
  if (/threads\.(net|com)/.test(s)) return "Threads"
  if (/instagram\./.test(s)) return "Instagram"
  if (/zalo\./.test(s)) return "Zalo"
  return "Website"
}
/** Như v8-1: link nhận ra nền tảng thì lấy nền tảng đó; link lạ thì giữ nền tảng đã chọn. */
export function platformFromLink(link: string, chosen: string) {
  if (!link) return chosen
  const d = detectPlatform(link)
  return d !== "Website" || chosen === "Website" ? d : chosen
}

const STALE_MS = 6 * 3600e3
/** Chưa cài khoá / dịch vụ: tắt tự cập nhật cho cả phiên làm việc. */
let notConfigured = false
const tried = new Set<string>()

type Result = { ok: true } | { notConfigured: true } | { error: string }

async function callStats(postId: string, auto = false): Promise<Result> {
  const { data, error } = await supabase.functions.invoke("post-stats", { body: { post_id: postId, auto } })
  if (error) {
    const res = (error as { context?: Response }).context
    try {
      const j = res && typeof res.json === "function" ? await res.json() : null
      if (j?.error) return { error: String(j.error) }
    } catch {
      /* bỏ qua */
    }
    return { error: errorText(error) }
  }
  if (data?.error === "not_configured") {
    notConfigured = true
    return { notConfigured: true }
  }
  if (data?.error) return { error: String(data.error) }
  return { ok: true }
}

export function usePostStats() {
  const qc = useQueryClient()
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null)
  const reload = useCallback(() => qc.invalidateQueries({ queryKey: ["table", "posts"] }), [qc])

  const refreshOne = useCallback(
    async (postId: string, quiet = false, auto = false) => {
      setBusy((s) => new Set(s).add(postId))
      try {
        const r = await callStats(postId, auto)
        if (!quiet) {
          if ("notConfigured" in r) toast.info("Chưa cài tự cập nhật lượt xem. Quản trị viên nhập khoá YouTube ở Cài đặt, hoặc gõ số tay vào ô.")
          else if ("error" in r) toast.error(r.error)
        }
        return r
      } finally {
        setBusy((s) => {
          const n = new Set(s)
          n.delete(postId)
          return n
        })
        void reload()
      }
    },
    [reload],
  )

  const refreshAll = useCallback(
    async (posts: Post[]) => {
      const list = posts.filter((p) => p.link)
      if (!list.length) {
        toast.info("Chưa có bài đăng nào có link để cập nhật")
        return
      }
      let fails = 0
      setBulk({ done: 0, total: list.length })
      for (let i = 0; i < list.length; i++) {
        const r = await refreshOne(list[i].id, true)
        if ("notConfigured" in r) {
          toast.info("Chưa cài tự cập nhật lượt xem. Quản trị viên nhập khoá YouTube ở Cài đặt, hoặc gõ số tay vào ô.")
          break
        }
        if ("error" in r) fails++
        setBulk({ done: i + 1, total: list.length })
      }
      setBulk(null)
      if (!notConfigured) fails ? toast.warning(`Đã cập nhật, ${fails} bài không lấy được số liệu`) : toast.success("Đã cập nhật số liệu bài đăng")
    },
    [refreshOne],
  )

  return { busy, bulk, refreshOne, refreshAll }
}

/** Khi mở trang: tự cập nhật bài có link mà số liệu cũ hơn 6 giờ, lần lượt từng bài, mỗi bài một lần mỗi phiên. */
export function useAutoRefresh(posts: Post[], refreshOne: (id: string, quiet?: boolean, auto?: boolean) => Promise<Result>) {
  const running = useRef(false)
  useEffect(() => {
    if (running.current || notConfigured) return
    // Chỉ bài trong 45 ngày gần đây (bài cũ ít đổi, giữ hạn mức dịch vụ miễn phí); bấm tay thì vẫn cập nhật được
    const since = shiftDate(today(), -45)
    const due = posts.filter(
      (p) => p.link && !p.deleted_at && p.post_date >= since && !tried.has(p.id) && (!p.stats_updated_at || Date.now() - Date.parse(p.stats_updated_at) > STALE_MS),
    )
    if (!due.length) return
    running.current = true
    void (async () => {
      for (const p of due) {
        if (notConfigured) break
        tried.add(p.id)
        await refreshOne(p.id, true, true)
      }
      running.current = false
    })()
  }, [posts, refreshOne])
}

/** Ô "Cập nhật số liệu": giờ cập nhật gần nhất (rê xem lịch sử), lỗi nếu có, nút làm mới. */
export function StatsCell({ post, busy, onRefresh, compact }: { post: Post; busy: boolean; onRefresh: () => void; compact?: boolean }) {
  if (!post.link) return <span className="text-muted">—</span>
  const hist = (post.stats_history ?? []).slice(-8)
  const tip = hist.length ? hist.map((h) => `${vd(h.t.slice(0, 10)).slice(0, 5)}: ${num(h.v)} xem`).join("\n") : "Chưa có lịch sử"
  const when = post.stats_updated_at
    ? new Date(post.stats_updated_at).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : ""
  return (
    <div className={cn("flex min-w-0 items-center gap-1.5", compact ? "" : "justify-end")}>
      {post.stats_error ? (
        <span className="flex min-w-0 items-center gap-1 text-xs text-[var(--warning)]" title={post.stats_error}>
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          <span className="text-pretty">{post.stats_error}</span>
        </span>
      ) : when ? (
        <span className="text-xs whitespace-nowrap text-muted tabular-nums" title={tip}>
          {when}
        </span>
      ) : (
        <span className="text-xs text-muted">Chưa lấy</span>
      )}
      <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Cập nhật số liệu bài ${post.title || post.platform}`} title="Cập nhật số liệu" onClick={onRefresh} isLoading={busy}>
        {busy ? null : <RefreshCw />}
      </Button>
    </div>
  )
}
