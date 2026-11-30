/* Marketing (vMkt của bản v5): bài đăng theo nền tảng và hiệu quả từng nguồn trong kỳ.
   Chi phí bài đăng tự cộng vào mục Tài chính. Mọi người dùng được. */
import { useState } from "react"
import { Link } from "react-router"
import { AlertTriangle, ExternalLink, Eye, Megaphone, MoreHorizontal, Pencil, Plus, Trash2, UserCheck, Users, Wallet, Receipt } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Badge, Card, CardHeader, EmptyState, StatCard, Subject } from "@/components/common"
import { FormDialog, type Values } from "@/components/form-dialog"
import { PeriodBar, usePeriod } from "@/components/period-bar"
import { DataTable } from "@/components/reports/data-table"
import { POST_FORMATS, POST_PLATFORMS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { marketingReport, peopleOptions } from "@/lib/domain"
import { money, num, today, vd } from "@/lib/format"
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
      className="h-8 w-24 rounded-lg px-2 text-right tabular-nums"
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
      <span className="line-clamp-2">{text}</span>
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
  const T = r.total
  const editing = edit && edit !== "new" ? edit : null

  return (
    <div className="flex flex-col gap-4">
      <PeriodBar period={period} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Bài đăng" value={num(T.posts)} sub={period.label} icon={Megaphone} />
        <StatCard label="Lượt xem" value={num(T.views)} sub={`Tương tác ${num(T.inter)}`} icon={Eye} />
        <StatCard label="Chi phí bài đăng" value={money(T.cost)} sub="Tự tính vào Tài chính" icon={Wallet} />
        <StatCard label="Liên hệ mới" value={num(T.leads)} sub={T.leads && T.cost ? `~${money(T.cost / T.leads)} / liên hệ` : "Khách có ngày liên hệ trong kỳ"} icon={Users} />
        <StatCard
          label="Học viên chốt"
          value={num(T.won)}
          tone={T.won ? "success" : undefined}
          sub={[T.leads ? `${pct(T.won, T.leads)} tỉ lệ chốt` : "", T.won && T.cost ? `~${money(T.cost / T.won)} / HV` : ""].filter(Boolean).join(" · ") || "Khách chuyển Thành công trong kỳ"}
          icon={UserCheck}
        />
        <StatCard label="Doanh thu từ nguồn đã biết" value={money(r.knownRevenue)} tone={r.knownRevenue ? "success" : undefined} sub="Đã thu trong kỳ" icon={Receipt} />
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
        <CardHeader title={`Hiệu quả theo nền tảng · ${period.label}`} description="Bài đăng, lượt xem, chi phí lấy từ bài đăng; liên hệ, chốt lấy theo nguồn của khách tiềm năng; doanh thu theo nguồn của học viên đã đóng phí." />
        <div className="mt-3 border-t border-border">
          <DataTable
            rows={r.byPlatform}
            rowKey={([k]) => k}
            empty="Chưa có bài đăng, liên hệ hay khoản thu nào trong kỳ."
            cols={[
              { key: "k", head: "Nền tảng / nguồn", cell: ([k]) => <span className={k === "Chưa rõ" ? "text-muted" : "font-medium"}>{k}</span> },
              { key: "p", head: "Bài đăng", align: "right", cell: ([, o]) => (o.posts ? num(o.posts) : <Dash />) },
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
        <CardHeader title={`Học viên chốt từ các nền tảng · ${period.label}`} description="Khách tiềm năng chuyển sang Thành công trong kỳ." />
        <div className="mt-3 border-t border-border">
          <DataTable
            rows={r.won.slice().sort((x, y) => (y.converted_date ?? y.contact_date ?? "").localeCompare(x.converted_date ?? x.contact_date ?? ""))}
            rowKey={(l) => l.id}
            empty="Chưa chốt được khách nào trong kỳ."
            cols={[
              { key: "d", head: "Ngày chốt", className: "whitespace-nowrap", cell: (l) => (l.converted_date || l.contact_date ? vd(l.converted_date ?? l.contact_date) : <Dash />) },
              { key: "n", head: "Học viên", cell: (l) => <span className="font-medium">{l.name}</span> },
              { key: "s", head: "Nguồn", cell: (l) => (l.source ? <Badge>{l.source}</Badge> : <Badge tone="warning">Chưa rõ</Badge>) },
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
                {l.source ? <Badge>{l.source}</Badge> : <Badge tone="warning">Chưa rõ</Badge>}
              </div>
            )}
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title={`Bài đăng · ${period.label}`}
          description="Lượt xem, tương tác, liên hệ gõ thẳng vào ô để cập nhật theo thời gian."
          actions={
            <Button variant="default" onClick={() => setEdit("new")}>
              <Plus /> Thêm bài đăng
            </Button>
          }
        />
        {r.posts.length ? (
          <div className="mt-3 border-t border-border">
            <DataTable
              rows={r.posts}
              rowKey={(p) => p.id}
              cols={[
                { key: "d", head: "Ngày", className: "whitespace-nowrap", cell: (p) => vd(p.post_date) },
                { key: "pl", head: "Nền tảng", cell: (p) => <Badge>{p.platform}</Badge> },
                { key: "f", head: "Hình thức", className: "hidden xl:table-cell whitespace-nowrap", cell: (p) => p.format || <Dash /> },
                { key: "t", head: "Nội dung", className: "min-w-48 max-w-80", cell: (p) => <PostTitle p={p} /> },
                { key: "b", head: "Người đăng", className: "hidden 2xl:table-cell", cell: (p) => p.posted_by || <Dash /> },
                { key: "v", head: "Xem", align: "right", cell: (p) => <NumCell post={p} field="views" label="Lượt xem" /> },
                { key: "i", head: "Tương tác", align: "right", cell: (p) => <NumCell post={p} field="interactions" label="Tương tác" /> },
                { key: "l", head: "Liên hệ", align: "right", cell: (p) => <NumCell post={p} field="contacts" label="Liên hệ" /> },
                { key: "c", head: "Chi phí", align: "right", className: "whitespace-nowrap", cell: (p) => (p.cost ? money(p.cost) : <Dash />) },
                { key: "x", head: <span className="sr-only">Thao tác</span>, align: "right", cell: (p) => <PostMenu post={p} onEdit={() => setEdit(p)} /> },
              ]}
              mobile={(p) => (
                <div className="flex flex-col gap-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <Badge>{p.platform}</Badge>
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
          { key: "platform", label: "Nền tảng", type: "select", half: true, options: POST_PLATFORMS.map((x) => ({ value: x, label: x })) },
          { key: "format", label: "Hình thức", type: "select", half: true, options: POST_FORMATS.map((x) => ({ value: x, label: x })) },
          { key: "posted_by", label: "Người đăng", type: "select", half: true, allowEmpty: "Chưa chọn", options: peopleOptions(m, true, editing?.posted_by) },
          { key: "title", label: "Nội dung, tiêu đề", placeholder: "Clip học viên Piano nhóm biểu diễn cuối khoá" },
          { key: "link", label: "Link bài đăng", placeholder: "https://…" },
          { key: "views", label: "Lượt xem, tiếp cận", type: "number", half: true },
          { key: "interactions", label: "Tương tác", type: "number", half: true, hint: "Thích + bình luận + chia sẻ" },
          { key: "contacts", label: "Tin nhắn, liên hệ nhận được", type: "number", half: true },
          { key: "cost", label: "Chi phí quảng cáo", type: "money", half: true, hint: "Tự tính vào mục Tài chính" },
        ]}
        onSubmit={async (v: Values) => {
          const row = {
            ...(editing ?? { meta: {} }),
            post_date: String(v.post_date),
            platform: String(v.platform || "Khác"),
            format: String(v.format ?? ""),
            title: String(v.title ?? ""),
            link: String(v.link ?? "").trim(),
            posted_by: String(v.posted_by ?? ""),
            views: Number(v.views) || 0,
            interactions: Number(v.interactions) || 0,
            contacts: Number(v.contacts) || 0,
            cost: Number(v.cost) || 0,
          }
          await mut.save("posts", row as unknown as Record<string, unknown>, editing ? "Đã lưu bài đăng" : "Đã thêm bài đăng")
        }}
      />
    </div>
  )
}
