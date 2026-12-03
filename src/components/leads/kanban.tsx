/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Tiềm năng dạng cột theo trạng thái (quy ước CRM): hai cột đang theo (Chưa phản hồi, Đang tư vấn) ở trước,
   khách đã chốt / không thành tách sang cột "Đã đóng" gọn bên phải. Kéo thẻ sang cột khác để đổi trạng thái;
   bấm thẻ mở hồ sơ khách (đổi trạng thái ở đó, dùng được trên màn cảm ứng). Thẻ chỉ có Gọi · Zalo · ⋯.
   Bảng cuộn ngang trong khung của nó, trang không cuộn ngang. */
import { useState, type DragEvent, type ReactNode } from "react"
import { UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Subject } from "@/components/common"
import { PlatformBadge } from "@/components/platform-icon"
import { phoneFmt, today, vd, vdShort } from "@/lib/format"
import type { Lead } from "@/lib/types"
import { cn } from "@/lib/utils"
import { byUrgency, followUp } from "./follow-up"
import { LeadQuickActions, firstPhone, lastNote, type LeadActions } from "./contact"
import { PersonAvatar } from "@/components/person-avatar"
import { TRIAL_BADGE } from "./trial"
import { nextTrial } from "@/lib/trials"

export function FollowUpBadge({ l, withDate }: { l: Lead; withDate?: boolean }) {
  const t = nextTrial(l, today())
  if (t) return <Badge className={TRIAL_BADGE}>Học thử {t.date === today() ? "hôm nay" : vdShort(t.date)} {t.start}</Badge>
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

interface Handlers extends LeadActions {
  onStatus: (l: Lead, status: string) => void
  /** Bấm thẻ: mở hồ sơ khách */
  onOpen: (l: Lead) => void
}

function LeadCard({ l, h, compact, dragging, onDragStart, onDragEnd }: {
  l: Lead
  h: Handlers
  compact?: boolean
  dragging: boolean
  onDragStart: (e: DragEvent) => void
  onDragEnd: () => void
}) {
  const note = lastNote(l.note)
  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={() => h.onOpen(l)}
      className={cn(
        "group relative flex cursor-pointer flex-col gap-1.5 rounded-xl border border-border bg-surface p-3 transition-[border-color,opacity,background-color] duration-150 hover:border-border-strong active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      <div className="flex items-start gap-2">
        <PersonAvatar name={l.name} seed={l.id} size={compact ? 24 : 30} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <button type="button" onClick={(e) => (e.stopPropagation(), h.onOpen(l))} className="-my-1 block max-w-full cursor-pointer py-1 text-left text-pretty break-words text-sm font-medium hover:underline" title={l.name}>
            {l.name}
          </button>
          {l.phone && !compact ? <p className="truncate text-xs text-muted tabular-nums">{phoneFmt(firstPhone(l.phone))}</p> : null}
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted">
        <Subject name={l.subject || "Chưa rõ môn"} className="min-w-0" />
        <PlatformBadge name={l.source} className="h-5 px-1.5" />
      </div>
      {note && !compact ? <p className="line-clamp-2 text-xs text-pretty text-foreground/75">{note}</p> : null}
      {!compact ? <FollowUpBadge l={l} withDate /> : null}
      {l.status === "Thành công" && !l.converted ? (
        <Badge tone="warning" className="w-fit">
          <UserPlus className="size-3" aria-hidden /> Chưa chuyển thành học viên
        </Badge>
      ) : null}
      {/* Máy có chuột: nút nổi góc phải khi rê, không chiếm chỗ của tên. Màn cảm ứng: một hàng nút cuối thẻ. */}
      <LeadQuickActions l={l} a={h} className="pointer-fine:absolute pointer-fine:top-1.5 pointer-fine:right-1.5 pointer-fine:rounded-lg pointer-fine:bg-surface/95 pointer-fine:shadow-card pointer-coarse:-mb-1 pointer-coarse:self-end" />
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
