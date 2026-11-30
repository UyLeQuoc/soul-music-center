/* Tiềm năng dạng cột theo trạng thái (quy ước CRM): hai cột đang theo (Chưa phản hồi, Đang tư vấn) ở trước,
   khách đã chốt / không thành tách sang cột "Đã đóng" gọn bên phải. Kéo thẻ sang cột khác để đổi trạng thái;
   trên màn cảm ứng đổi trong menu ⋯ của thẻ. Bảng cuộn ngang trong khung của nó, trang không cuộn ngang. */
import { useState, type DragEvent, type ReactNode } from "react"
import { Check, MoreHorizontal, Pencil, Phone, Trash2, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge, Subject } from "@/components/common"
import { LEAD_STATUSES } from "@/lib/constants"
import { phoneFmt, vd } from "@/lib/format"
import type { Lead } from "@/lib/types"
import { cn } from "@/lib/utils"
import { byUrgency, followUp } from "./follow-up"

export function FollowUpBadge({ l, withDate }: { l: Lead; withDate?: boolean }) {
  const f = followUp(l)
  if (f) return <Badge tone={f.tone}>{f.label}</Badge>
  if (withDate && l.follow_up_date) return <span className="text-xs text-muted tabular-nums">Hẹn {vd(l.follow_up_date)}</span>
  return null
}

const DOT: Record<string, string> = {
  "Chưa phản hồi": "bg-[var(--warning)]",
  "Đang tư vấn": "bg-primary",
  "Thành công": "bg-[var(--success)]",
  "Không thành công": "bg-[var(--error)]",
}

interface Handlers {
  onStatus: (l: Lead, status: string) => void
  onEdit: (l: Lead) => void
  onTrash: (l: Lead) => void
  onConvert: (l: Lead) => void
  converting: string | null
}

function CardMenu({ l, h }: { l: Lead; h: Handlers }) {
  const phone = l.phone.split(",")[0].trim()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="-mt-1 -mr-1 shrink-0" aria-label={`Thao tác với ${l.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs text-muted">Chuyển sang</DropdownMenuLabel>
        {LEAD_STATUSES.map((s) => (
          <DropdownMenuItem key={s} disabled={s === l.status} onSelect={() => h.onStatus(l, s)}>
            <span className={cn("size-2 shrink-0 rounded-full", DOT[s])} aria-hidden />
            <span className="flex-1">{s}</span>
            {s === l.status ? <Check className="size-4" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {phone ? (
          <DropdownMenuItem asChild>
            <a href={`tel:${phone.replace(/\s/g, "")}`}>
              <Phone /> Gọi {phoneFmt(phone)}
            </a>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => h.onEdit(l)}>
          <Pencil /> Sửa thông tin
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => h.onTrash(l)}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ConvertButton({ l, h, className }: { l: Lead; h: Handlers; className?: string }) {
  if (l.status !== "Thành công" || l.converted) return null
  return (
    <Button size="sm" className={className} isLoading={h.converting === l.id} onClick={() => h.onConvert(l)}>
      {h.converting === l.id ? null : <UserPlus />} Chuyển thành học viên
    </Button>
  )
}

function LeadCard({ l, h, compact, dragging, onDragStart, onDragEnd }: {
  l: Lead
  h: Handlers
  compact?: boolean
  dragging: boolean
  onDragStart: (e: DragEvent) => void
  onDragEnd: () => void
}) {
  const meta = [l.phone ? phoneFmt(l.phone.split(",")[0]) : "", l.advisor ? `Tư vấn: ${l.advisor}` : ""].filter(Boolean).join(" · ")
  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        "flex cursor-grab flex-col gap-1.5 rounded-xl border border-border bg-surface p-3 transition-[translate,border-color,opacity] duration-150 hover:-translate-y-0.5 hover:border-border-strong active:cursor-grabbing motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        dragging && "opacity-40",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => h.onEdit(l)} className="-my-1 block max-w-full cursor-pointer truncate py-1 text-left text-sm font-medium hover:underline" title={l.name}>
            {l.name}
          </button>
          {l.parent && !compact ? <p className="truncate text-xs text-muted">PH: {l.parent}</p> : null}
        </div>
        <CardMenu l={l} h={h} />
      </div>
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
        <Subject name={l.subject} className="min-w-0" />
        {l.source ? <span className="shrink-0 truncate">· {l.source}</span> : null}
      </div>
      {meta && !compact ? <p className="truncate text-xs text-muted tabular-nums">{meta}</p> : null}
      {!compact ? <FollowUpBadge l={l} withDate /> : null}
      <ConvertButton l={l} h={h} className="mt-1 w-full" />
    </article>
  )
}

function Column({ status, count, wide, over, children, onDragOver, onDrop, onDragLeave, footer }: {
  status: string
  count: number
  wide?: boolean
  over: boolean
  children: ReactNode
  onDragOver: (e: DragEvent) => void
  onDrop: (e: DragEvent) => void
  onDragLeave: (e: DragEvent) => void
  footer?: ReactNode
}) {
  return (
    <section
      aria-label={`${status}, ${count} khách`}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragLeave={onDragLeave}
      className={cn(
        "flex shrink-0 flex-col rounded-xl border border-transparent bg-background-hover/40 p-2 transition-colors",
        wide ? "w-[min(85vw,300px)] lg:w-auto lg:min-w-[260px] lg:flex-1" : "w-[min(85vw,260px)]",
        over && "border-primary/40 bg-primary-light",
      )}
    >
      <header className="flex h-9 items-center gap-2 px-1.5">
        <span className={cn("size-2 shrink-0 rounded-full", DOT[status])} aria-hidden />
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{status}</h3>
        <span className="text-xs text-foreground/70 tabular-nums">{count}</span>
      </header>
      <div className="flex flex-col gap-2">{children}</div>
      {footer}
    </section>
  )
}

export function LeadBoard({ leads, onShowAll, ...h }: Handlers & { leads: Lead[]; onShowAll: (status: string) => void }) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const dnd = (status: string) => ({
    over: over === status,
    onDragOver: (e: DragEvent) => {
      if (!dragId) return
      e.preventDefault()
      e.dataTransfer.dropEffect = "move"
      if (over !== status) setOver(status)
    },
    onDragLeave: (e: DragEvent) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver((o) => (o === status ? null : o))
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      const id = e.dataTransfer.getData("text/plain") || dragId
      const l = leads.find((x) => x.id === id)
      setOver(null)
      setDragId(null)
      if (l && l.status !== status) h.onStatus(l, status)
    },
  })
  const card = (l: Lead, compact?: boolean) => (
    <LeadCard
      key={l.id}
      l={l}
      h={h}
      compact={compact}
      dragging={dragId === l.id}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", l.id)
        e.dataTransfer.effectAllowed = "move"
        setDragId(l.id)
      }}
      onDragEnd={() => {
        setDragId(null)
        setOver(null)
      }}
    />
  )
  const of = (s: string) => leads.filter((l) => l.status === s)
  const recent = (a: Lead[]) =>
    a.slice().sort(
      (x, y) =>
        Number(x.converted) - Number(y.converted) ||
        (y.converted_date ?? y.contact_date ?? "").localeCompare(x.converted_date ?? x.contact_date ?? "") ||
        (Number(y.seq) || 0) - (Number(x.seq) || 0),
    )

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
      <div className="flex min-w-max items-start gap-3 lg:min-w-0">
        {["Chưa phản hồi", "Đang tư vấn"].map((s) => {
          const list = of(s).sort(byUrgency)
          return (
            <Column key={s} status={s} count={list.length} wide {...dnd(s)}>
              {list.length ? list.map((l) => card(l)) : <p className="px-1.5 py-6 text-center text-xs text-foreground/70">Kéo thẻ vào đây</p>}
            </Column>
          )
        })}
        <div className="flex shrink-0 flex-col gap-3">
          {["Thành công", "Không thành công"].map((s) => {
            const list = recent(of(s))
            return (
              <Column
                key={s}
                status={s}
                count={list.length}
                {...dnd(s)}
                footer={
                  list.length > 5 ? (
                    <Button variant="ghost" size="sm" className="mt-2 w-full text-foreground/70" onClick={() => onShowAll(s)}>
                      Xem tất cả {list.length}
                    </Button>
                  ) : null
                }
              >
                {list.length ? list.slice(0, 5).map((l) => card(l, true)) : <p className="px-1.5 py-4 text-center text-xs text-foreground/70">Kéo thẻ vào đây</p>}
              </Column>
            )
          })}
        </div>
      </div>
    </div>
  )
}
