/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Marketing (vMkt của bản v8-1): bài đăng + sự kiện theo nền tảng và hiệu quả từng nguồn trong kỳ.
   Dán link bài đăng → tự nhận nền tảng, tự lấy lượt xem (Edge Function post-stats). Chi phí bài đăng
   và sự kiện tự cộng vào mục Tài chính. Mọi người dùng được. */
import { cn } from "@/lib/utils"
import { useState } from "react"
import { Link } from "react-router"
import { AlertTriangle, ExternalLink, Eye, Megaphone, MoreHorizontal, Pencil, Plus, Receipt, RefreshCw, Trash2, TrendingUp, UserCheck, Users, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { AnimatedNumber, Card, CardHeader, EmptyState, SearchInput, StatCard, Subject } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, NoMatch, ResultCount, countBy, useUrlFilters } from "@/components/filter-bar"
import { MarketingEvents } from "@/components/marketing/events"
import { PlatformBadge, PlatformIcon, PlatformLabel } from "@/components/platform-icon"
import { StatsCell, platformFromLink, useAutoRefresh, usePostStats } from "@/components/marketing/post-stats"
import { FormDialog, type Values } from "@/components/form-dialog"
import { PeriodBar, usePeriod } from "@/components/period-bar"
import { DataTable } from "@/components/reports/data-table"
import { POST_FORMATS, POST_PLATFORMS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { live, marketingReport, peopleOptions } from "@/lib/domain"
import { matches, money, num, today, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Post } from "@/lib/types"

const pct = (a: number, b: number) => (b ? `${Math.round((a * 100) / b)}%` : "—")
const Dash = () => <span className="text-muted">—</span>

/** Ô số sửa tại chỗ (lượt xem, tương tác, liên hệ): lưu khi rời ô. */
function NumCell({ post, field, label }: { post: Post; field: "views" | "interactions" | "contacts"; label: string }) {
  const mut = useMutations()
  const [draft, setDraft] = useState<string | null>(null)
  const value = Number(post[field]) || 0
  return (
    <Input
      inputMode="numeric"
      aria-label={`${label} của bài ${post.title || post.platform}`}
      value={draft ?? (value ? num(value) : "")}
      placeholder="0"
      onFocus={(e) => {
        setDraft(value ? String(value) : "")
        requestAnimationFrame(() => e.target.select())
      }}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
      onBlur={() => {
        const n = Number(draft ?? value) || 0
        setDraft(null)
        if (n !== value) void mut.patch("posts", post.id, { [field]: n })
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur()
      }}
      className="h-8 w-20 rounded-lg px-2 text-right tabular-nums max-sm:w-full"
    />
  )
}

function PostMenu({ post, onEdit }: { post: Post; onEdit: () => void }) {
  const mut = useMutations()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác với bài ${post.title || post.platform}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Sửa bài đăng
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("posts", post.id, "bài đăng")}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function PostTitle({ p }: { p: Post }) {
  const text = p.title || p.link || "Chưa ghi nội dung"
  if (!p.link) return <span className={p.title ? "line-clamp-2 text-pretty" : "text-muted"}>{text}</span>
  return (
    <a href={p.link} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-start gap-1 text-pretty decoration-foreground/30 underline-offset-4 hover:underline" title={p.link}>
      <span className={cn("line-clamp-2", !p.title && "break-all")}>{text}</span>
      <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden />
    </a>
  )
}

export default function MarketingPage() {
  const m = useM()
  const mut = useMutations()
  const period = usePeriod("m")
  const [edit, setEdit] = useState<Post | "new" | null>(null)
  const r = marketingReport(m, period.a, period.b)
  /* Lọc bài đăng trên URL: ?q= (nội dung, link, người đăng) &nt= (nền tảng) &hthuc= (hình thức) */
  const pf = useUrlFilters(["q", "nt", "hthuc"] as const)
  const pq = pf.get("q")
  const nt = pf.get("nt")
  const hthuc = pf.get("hthuc")
  const posts = r.posts.filter((x) => (!nt || x.platform === nt) && (!hthuc || (x.format || "") === hthuc) && matches(pq, x.title, x.link, x.posted_by, x.platform, x.format))
  const platformCounts = countBy(r.posts, (x) => x.platform)
  const formatCounts = countBy(r.posts.filter((x) => x.format), (x) => x.format)
  const T = r.total
  const editing = edit && edit !== "new" ? edit : null
  const stats = usePostStats()
  useAutoRefresh(live(m.db.posts), stats.refreshOne)

  return (
    <div className="flex flex-col gap-4">
      <PeriodBar period={period} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Bài đăng / hoạt động" value={T.posts} sub={period.label} icon={Megaphone} />
        <StatCard label="Lượt xem" value={T.views} sub={`Tương tác ${num(T.inter)}`} icon={Eye} />
        <StatCard label="Chi phí marketing" value={<AnimatedNumber value={T.cost} money />} sub="Bài đăng + sự kiện, tính vào Tài chính" icon={Wallet} />
        <StatCard label="Liên hệ mới" value={T.leads} sub={T.leads && T.cost ? `~${money(T.cost / T.leads)} / liên hệ` : "Khách có ngày liên hệ trong kỳ"} icon={Users} />
        <StatCard
          label="Học viên chốt"
          value={T.won}
          tone={T.won ? "success" : undefined}
          sub={[T.leads ? `${pct(T.won, T.leads)} tỉ lệ chốt` : "", T.won && T.cost ? `~${money(T.cost / T.won)} / HV` : ""].filter(Boolean).join(" · ") || "Khách chuyển Thành công trong kỳ"}
          icon={UserCheck}
        />
        <StatCard label="Doanh thu từ nguồn đã biết" value={<AnimatedNumber value={r.knownRevenue} money />} tone={r.knownRevenue ? "success" : undefined} sub="Đã thu trong kỳ" icon={Receipt} />
      </div>

      {r.noSource ? (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-bg)] px-4 py-3 text-sm sm:flex-row sm:items-center">
          <AlertTriangle className="size-4 shrink-0 text-[var(--warning)]" aria-hidden />
          <p className="min-w-0 flex-1 text-pretty text-[var(--warning)]">
            Có <b className="font-semibold tabular-nums">{r.noSource}</b> liên hệ trong kỳ chưa ghi nguồn, nên số liệu theo nền tảng chưa đủ. Vào Tiềm năng chọn Nguồn cho từng khách.
          </p>
          <Button asChild size="sm" className="w-fit">
            <Link to="/tiem-nang?xem=bang">Mở Tiềm năng</Link>
          </Button>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader icon={TrendingUp} title={`Hiệu quả theo nền tảng · ${period.label}`} description='Bài đăng, lượt xem, chi phí lấy từ bài đăng và sự kiện (dòng "Sự kiện"); liên hệ, chốt lấy theo nguồn của khách tiềm năng; doanh thu theo nguồn của học viên đã đóng phí.' />
        <div className="mt-3 border-t border-border">
          <DataTable
            rows={r.byPlatform}
            rowKey={([k]) => k}
            empty="Chưa có bài đăng, liên hệ hay khoản thu nào trong kỳ."
            cols={[
              { key: "k", head: "Nền tảng / nguồn", cell: ([k]) => <PlatformLabel name={k === "Chưa rõ" ? "" : k} className={k === "Chưa rõ" ? "text-muted" : "font-medium"}>{k}</PlatformLabel> },
              { key: "p", head: "Bài đăng / hoạt động", align: "right", cell: ([, o]) => (o.posts ? num(o.posts) : <Dash />) },
              { key: "v", head: "Lượt xem", align: "right", cell: ([, o]) => (o.views ? num(o.views) : <Dash />) },
              { key: "i", head: "Tương tác", align: "right", className: "hidden xl:table-cell", cell: ([, o]) => (o.inter ? num(o.inter) : <Dash />) },
              { key: "c", head: "Chi phí", align: "right", cell: ([, o]) => (o.cost ? money(o.cost) : <Dash />) },
              { key: "l", head: "Liên hệ", align: "right", cell: ([, o]) => (o.leads ? num(o.leads) : <Dash />) },
              { key: "w", head: "Chốt", align: "right", cell: ([, o]) => (o.won ? <span className="font-medium text-[var(--success)]">{num(o.won)}</span> : <Dash />) },
              { key: "r", head: "Tỉ lệ chốt", align: "right", cell: ([, o]) => (o.leads ? pct(o.won, o.leads) : <Dash />) },
              { key: "d", head: "Doanh thu", align: "right", cell: ([, o]) => (o.revenue ? money(o.revenue) : <Dash />) },
              { key: "cp", head: "Chi phí / chốt", align: "right", className: "hidden lg:table-cell", cell: ([, o]) => (o.won && o.cost ? money(o.cost / o.won) : <Dash />) },
            ]}
            mobile={([k, o]) => (
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className={k === "Chưa rõ" ? "text-sm text-muted" : "text-sm font-medium"}>{k}</p>
                  <p className="mt-0.5 text-xs text-pretty text-muted tabular-nums">
                    {[
                      o.posts ? `${num(o.posts)} bài` : "",
                      o.views ? `${num(o.views)} lượt xem` : "",
                      o.cost ? `chi ${money(o.cost)}` : "",
                      o.leads ? `${num(o.leads)} liên hệ` : "",
                      o.won ? `${num(o.won)} chốt (${pct(o.won, o.leads)})` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </p>
                </div>
                <span className="shrink-0 text-sm tabular-nums">{o.revenue ? money(o.revenue) : <Dash />}</span>
              </div>
            )}
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader icon={UserCheck} title={`Học viên chốt từ các nền tảng · ${period.label}`} description="Khách tiềm năng chuyển sang Thành công trong kỳ." />
        <div className="mt-3 border-t border-border">
          <DataTable
            rows={r.won.slice().sort((x, y) => (y.converted_date ?? y.contact_date ?? "").localeCompare(x.converted_date ?? x.contact_date ?? ""))}
            rowKey={(l) => l.id}
            empty="Chưa chốt được khách nào trong kỳ."
            cols={[
              { key: "d", head: "Ngày chốt", className: "whitespace-nowrap", cell: (l) => (l.converted_date || l.contact_date ? vd(l.converted_date ?? l.contact_date) : <Dash />) },
              { key: "n", head: "Học viên", cell: (l) => <span className="font-medium">{l.name}</span> },
              { key: "s", head: "Nguồn", cell: (l) => <PlatformBadge name={l.source} /> },
              { key: "m", head: "Môn", cell: (l) => <Subject name={l.subject} className="whitespace-nowrap" /> },
              { key: "a", head: "Người tư vấn", cell: (l) => l.advisor || <Dash /> },
            ]}
            mobile={(l) => (
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{l.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {[l.converted_date || l.contact_date ? vd(l.converted_date ?? l.contact_date) : "", l.subject, l.advisor ? `Tư vấn: ${l.advisor}` : ""].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <PlatformBadge name={l.source} />
              </div>
            )}
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader icon={Megaphone}
          title={`Bài đăng · ${period.label}`}
          description="Có link thì app tự lấy lượt xem khi nền tảng cho phép (YouTube; nền tảng khác cần cài ở Cài đặt). Không lấy được thì gõ thẳng vào ô."
          actions={
            <>
              <Button onClick={() => void stats.refreshAll(posts)} isLoading={!!stats.bulk} disabled={!posts.some((p) => p.link)}>
                {stats.bulk ? null : <RefreshCw />}
                {stats.bulk ? `Đang cập nhật ${stats.bulk.done}/${stats.bulk.total}` : "Cập nhật số liệu"}
              </Button>
              <Button variant="default" onClick={() => setEdit("new")}>
                <Plus /> Thêm bài đăng
              </Button>
            </>
          }
        />
        {r.posts.length ? (
          <div className="flex flex-col gap-2 px-4 pt-3 sm:px-5">
            <FilterBar>
              <SearchInput value={pq} onChange={(v) => pf.set("q", v)} placeholder="Tìm nội dung, link, người đăng…" className="col-span-2 sm:w-64 sm:shrink-0" />
              <FilterSelect
                label="Lọc theo nền tảng"
                allLabel="Mọi nền tảng"
                value={nt}
                onChange={(v) => pf.set("nt", v)}
                options={POST_PLATFORMS.filter((x) => platformCounts.has(x) || x === nt).map((x) => ({ value: x, label: x, icon: <PlatformIcon name={x} />, count: platformCounts.get(x) ?? 0 }))}
              />
              <FilterSelect
                label="Lọc theo hình thức"
                allLabel="Mọi hình thức"
                value={hthuc}
                onChange={(v) => pf.set("hthuc", v)}
                className="sm:w-44"
                options={POST_FORMATS.filter((x) => formatCounts.has(x) || x === hthuc).map((x) => ({ value: x, label: x, count: formatCounts.get(x) ?? 0 }))}
              />
              <ClearFilters show={pf.active} onClear={pf.clear} />
            </FilterBar>
            <ResultCount show={pf.active} count={posts.length} unit="bài đăng" />
          </div>
        ) : null}
        {r.posts.length && !posts.length ? (
          <NoMatch what="bài đăng nào" onClear={pf.clear} />
        ) : r.posts.length ? (
          <div className="mt-3 border-t border-border">
            <DataTable
              rows={posts}
              rowKey={(p) => p.id}
              cols={[
                { key: "d", head: "Ngày", className: "whitespace-nowrap", cell: (p) => vd(p.post_date) },
                { key: "pl", head: "Nền tảng", cell: (p) => <PlatformBadge name={p.platform} /> },
                { key: "f", head: "Hình thức", className: "hidden 2xl:table-cell whitespace-nowrap", cell: (p) => p.format || <Dash /> },
                {
                  key: "t",
                  head: "Nội dung",
                  className: "min-w-44 max-w-80",
                  cell: (p) => (
                    <div className="flex min-w-0 flex-col gap-1">
                      <PostTitle p={p} />
                      {p.link ? (
                        <div className="2xl:hidden">
                          <StatsCell post={p} compact busy={stats.busy.has(p.id)} onRefresh={() => void stats.refreshOne(p.id)} />
                        </div>
                      ) : null}
                    </div>
                  ),
                },
                { key: "b", head: "Người đăng", className: "hidden 2xl:table-cell", cell: (p) => p.posted_by || <Dash /> },
                { key: "v", head: "Xem", align: "right", cell: (p) => <NumCell post={p} field="views" label="Lượt xem" /> },
                { key: "i", head: "Tương tác", align: "right", cell: (p) => <NumCell post={p} field="interactions" label="Tương tác" /> },
                { key: "l", head: "Liên hệ", align: "right", cell: (p) => <NumCell post={p} field="contacts" label="Liên hệ" /> },
                { key: "c", head: "Chi phí", align: "right", className: "whitespace-nowrap", cell: (p) => (p.cost ? money(p.cost) : <Dash />) },
                {
                  key: "u",
                  head: "Cập nhật số liệu",
                  align: "right",
                  className: "hidden 2xl:table-cell w-36",
                  cell: (p) => <StatsCell post={p} busy={stats.busy.has(p.id)} onRefresh={() => void stats.refreshOne(p.id)} />,
                },
                { key: "x", head: <span className="sr-only">Thao tác</span>, align: "right", cell: (p) => <PostMenu post={p} onEdit={() => setEdit(p)} /> },
              ]}
              mobile={(p) => (
                <div className="flex flex-col gap-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <PlatformBadge name={p.platform} />
                        <span className="tabular-nums">{vd(p.post_date)}</span>
                        {p.format ? <span>· {p.format}</span> : null}
                      </p>
                      <p className="mt-1 text-sm">
                        <PostTitle p={p} />
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{[p.posted_by, p.cost ? `Chi phí ${money(p.cost)}` : ""].filter(Boolean).join(" · ") || " "}</p>
                    </div>
                    <PostMenu post={p} onEdit={() => setEdit(p)} />
                  </div>
                  {p.link ? <StatsCell post={p} compact busy={stats.busy.has(p.id)} onRefresh={() => void stats.refreshOne(p.id)} /> : null}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ["views", "Lượt xem"],
                        ["interactions", "Tương tác"],
                        ["contacts", "Liên hệ"],
                      ] as const
                    ).map(([f, label]) => (
                      <label key={f} className="flex min-w-0 flex-col gap-1 text-xs text-muted">
                        {label}
                        <NumCell post={p} field={f} label={label} />
                      </label>
                    ))}
                  </div>
                </div>
              )}
            />
          </div>
        ) : (
          <EmptyState
            icon={Megaphone}
            title="Chưa có bài đăng nào trong kỳ"
            description="Ghi lại bài đăng Facebook, TikTok, Zalo… để biết nền tảng nào mang về nhiều học viên nhất."
            action={
              <Button onClick={() => setEdit("new")}>
                <Plus /> Thêm bài đăng
              </Button>
            }
          />
        )}
      </Card>

      <MarketingEvents a={period.a} b={period.b} label={period.label} />

      <FormDialog
        open={!!edit}
        onOpenChange={(o) => !o && setEdit(null)}
        title={editing ? "Sửa bài đăng" : "Thêm bài đăng"}
        initial={
          editing
            ? { ...editing }
            : { post_date: today(), platform: "Facebook", format: "Video ngắn", title: "", link: "", posted_by: "", views: 0, interactions: 0, contacts: 0, cost: 0 }
        }
        fields={[
          { key: "post_date", label: "Ngày đăng", type: "date", required: true, half: true },
          { key: "platform", label: "Nền tảng", type: "select", half: true, options: POST_PLATFORMS.map((x) => ({ value: x, label: x, icon: <PlatformIcon name={x} /> })) },
          { key: "format", label: "Hình thức", type: "select", half: true, options: POST_FORMATS.map((x) => ({ value: x, label: x })) },
          { key: "posted_by", label: "Người đăng", type: "select", half: true, allowEmpty: "Chưa chọn", options: peopleOptions(m, true, editing?.posted_by) },
          { key: "title", label: "Nội dung, tiêu đề", placeholder: "Clip học viên Piano nhóm biểu diễn cuối khoá" },
          { key: "link", label: "Link bài đăng", placeholder: "https://…", hint: "Dán link: lưu xong app tự nhận nền tảng (YouTube, TikTok, Facebook, Instagram, Threads, Zalo) và lấy lượt xem nếu nền tảng cho phép." },
          { key: "views", label: "Lượt xem, tiếp cận", type: "number", half: true },
          { key: "interactions", label: "Tương tác", type: "number", half: true, hint: "Thích + bình luận + chia sẻ" },
          { key: "contacts", label: "Tin nhắn, liên hệ nhận được", type: "number", half: true },
          { key: "cost", label: "Chi phí quảng cáo", type: "money", half: true, hint: "Tự tính vào mục Tài chính" },
        ]}
        onSubmit={async (v: Values) => {
          const link = String(v.link ?? "").trim()
          const row = {
            ...(editing ?? { meta: {} }),
            post_date: String(v.post_date),
            platform: platformFromLink(link, String(v.platform || "Khác")),
            format: String(v.format ?? ""),
            title: String(v.title ?? ""),
            link,
            posted_by: String(v.posted_by ?? ""),
            views: Number(v.views) || 0,
            interactions: Number(v.interactions) || 0,
            contacts: Number(v.contacts) || 0,
            cost: Number(v.cost) || 0,
          }
          const saved = await mut.save("posts", row as unknown as Record<string, unknown>, editing ? "Đã lưu bài đăng" : "Đã thêm bài đăng")
          if (link && (!editing || editing.link !== link)) void stats.refreshOne(String(saved.id), true)
        }}
      />
    </div>
  )
}
