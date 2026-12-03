/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Cài đặt (quản trị viên): khoá YouTube API và URL dịch vụ trung gian để Marketing tự lấy lượt xem.
   Lưu ở bảng `integrations` (chỉ quản trị viên đọc được); Edge Function post-stats đọc phía server. */
import { useEffect, useState } from "react"
import { Eye, EyeOff, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardHeader } from "@/components/common"
import { PlatformIcon } from "@/components/platform-icon"
import { errorText, supabase } from "@/lib/supabase"

interface Integ {
  youtube_api_key: string
  stats_url: string
  socialapis_token: string
}
const EMPTY: Integ = { youtube_api_key: "", stats_url: "", socialapis_token: "" }
const FIELDS = "youtube_api_key, stats_url, socialapis_token"

/** Ghi khoá từ file sao lưu (khi file có). */
export async function saveIntegrations(v: Partial<Integ>) {
  const patch: Partial<Integ> = {}
  if (v.youtube_api_key) patch.youtube_api_key = v.youtube_api_key.trim()
  if (v.stats_url) patch.stats_url = v.stats_url.trim()
  if (v.socialapis_token) patch.socialapis_token = v.socialapis_token.trim()
  if (!Object.keys(patch).length) return
  const { error } = await supabase.from("integrations").update(patch).eq("id", 1)
  if (error) throw error
}

export function IntegrationsCard() {
  const [saved, setSaved] = useState<Integ | null>(null)
  const [v, setV] = useState<Integ>(EMPTY)
  const [show, setShow] = useState(false)
  const [usage, setUsage] = useState<{ calls: number; limit: number } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    supabase
      .from("integrations")
      .select(`${FIELDS}, socialapis_month, socialapis_calls, socialapis_limit`)
      .eq("id", 1)
      .single()
      .then(({ data }) => {
        if (!alive || !data) return
        const d = data as Integ & { socialapis_month: string; socialapis_calls: number; socialapis_limit: number }
        const x = { youtube_api_key: d.youtube_api_key, stats_url: d.stats_url, socialapis_token: d.socialapis_token }
        setSaved(x)
        setV(x)
        setUsage({ calls: d.socialapis_month === new Date().toISOString().slice(0, 7) ? d.socialapis_calls : 0, limit: d.socialapis_limit })
      })
    return () => {
      alive = false
    }
  }, [])

  const dirty = !!saved && (v.youtube_api_key !== saved.youtube_api_key || v.stats_url !== saved.stats_url || v.socialapis_token !== saved.socialapis_token)
  const urlBad = !!v.stats_url && !/^https?:\/\/\S+$/i.test(v.stats_url.trim())

  return (
    <Card>
      <CardHeader icon={RefreshCw}
        title="Tự cập nhật lượt xem (Marketing)"
        description="Có cài thì bài đăng có link tự lấy lượt xem, tương tác khi mở Marketing. Không cài thì vẫn gõ số tay được."
      />
      <div className="grid grid-cols-1 gap-x-3 gap-y-4 p-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="yt-key">YouTube API key</Label>
          <div className="relative">
            <Input
              id="yt-key"
              type={show ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              value={v.youtube_api_key}
              placeholder="AIza…"
              onChange={(e) => setV((o) => ({ ...o, youtube_api_key: e.target.value }))}
              className="pr-10 font-mono"
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted hover:text-foreground"
              aria-label={show ? "Ẩn khoá" : "Hiện khoá"}
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <p className="text-xs text-pretty text-muted">Miễn phí: vào Google Cloud Console, tạo dự án, bật "YouTube Data API v3", tạo API key rồi dán vào đây. Khoá chỉ quản trị viên xem được.</p>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="sa-token" className="flex items-center gap-1.5">
            <PlatformIcon name="Facebook" size={14} /> Token SocialAPIs (Facebook)
          </Label>
          <Input
            id="sa-token"
            type={show ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            value={v.socialapis_token}
            placeholder="Dán token từ socialapis.io"
            onChange={(e) => setV((o) => ({ ...o, socialapis_token: e.target.value }))}
            className="font-mono"
          />
          <p className="text-xs text-pretty text-muted">
            Miễn phí 200 lượt/tháng: đăng ký ở socialapis.io → Dashboard → API key. Lấy tương tác (cảm xúc + bình luận + chia sẻ) của bài Facebook, video thì có cả lượt xem. Tự cập nhật bài 45 ngày gần đây, mỗi bài tối đa 1 lần/ngày, dừng trước khi hết lượt.
            {usage && saved?.socialapis_token ? (
              <span className="ml-1 font-medium text-foreground tabular-nums">
                Tháng này đã dùng {usage.calls}/{usage.limit} lượt.
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="stats-url">URL dịch vụ lấy số liệu (không bắt buộc)</Label>
          <Input
            id="stats-url"
            inputMode="url"
            spellCheck={false}
            value={v.stats_url}
            placeholder="https://…"
            aria-invalid={urlBad || undefined}
            onChange={(e) => setV((o) => ({ ...o, stats_url: e.target.value }))}
          />
          {urlBad ? (
            <p className="text-xs text-[var(--error-text)]">URL cần bắt đầu bằng http:// hoặc https://</p>
          ) : (
            <p className="text-xs text-pretty text-muted">
              Cho TikTok, Instagram, Threads… (các nền tảng này không cho đọc trực tiếp). App gọi <span className="font-mono">URL?url=LINK_BÀI</span> và đọc JSON {"{ views, likes, comments, shares, title }"}. YouTube và Facebook dùng khoá riêng ở trên nếu có.
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3 sm:px-5">
        <span className="mr-auto text-sm text-muted">{saved ? (dirty ? "Có thay đổi chưa lưu" : saved.youtube_api_key || saved.stats_url || saved.socialapis_token ? "Đã cài" : "Chưa cài") : "Đang tải…"}</span>
        <Button
          variant="default"
          disabled={!dirty || urlBad}
          isLoading={busy}
          onClick={async () => {
            setBusy(true)
            const next = { youtube_api_key: v.youtube_api_key.trim(), stats_url: v.stats_url.trim(), socialapis_token: v.socialapis_token.trim() }
            const { error } = await supabase.from("integrations").update(next).eq("id", 1)
            setBusy(false)
            if (error) return void toast.error(errorText(error))
            setSaved(next)
            setV(next)
            toast.success("Đã lưu cài đặt tự cập nhật lượt xem")
          }}
        >
          Lưu
        </Button>
      </div>
    </Card>
  )
}
