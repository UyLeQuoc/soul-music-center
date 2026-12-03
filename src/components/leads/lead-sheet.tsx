/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Hồ sơ một khách tiềm năng: ô trượt phải mở khi bấm dòng / thẻ. Sửa ngay tại chỗ trạng thái, người tư vấn,
   nguồn, ngày hẹn, ghi chú (cùng lệnh ghi như trước); Gọi / Zalo; chốt xong thì Chuyển thành học viên. */
import { useEffect, useState, type ReactNode } from "react"
import { CalendarClock, Pencil, Phone, Sparkles, Trash2, UserCheck, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { DatePicker, Subject } from "@/components/common"
import { PersonAvatar } from "@/components/person-avatar"
import { PlatformIcon } from "@/components/platform-icon"
import { useStudentPanel } from "@/components/student-panel"
import { LEAD_STATUSES, SOURCES } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { peopleOptions } from "@/lib/domain"
import { clean, phoneFmt, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Lead } from "@/lib/types"
import { cn } from "@/lib/utils"
import { FollowUpBadge } from "./kanban"
import { TrialHistory } from "./trial"
import { trialsOf } from "@/lib/trials"
import { firstPhone, telHref, zaloHref, type LeadActions } from "./contact"

const NONE = "__none"
const STATUS_ON: Record<string, string> = {
  "Chưa phản hồi": "bg-[var(--warning-bg)] text-[var(--warning)]",
  "Đang tư vấn": "bg-secondary text-foreground",
  "Thành công": "bg-[var(--success-bg)] text-[var(--success)]",
  "Không thành công": "bg-[var(--error-bg)] text-[var(--error-strong)]",
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label className="text-xs font-medium text-muted">{label}</Label>
      {children}
    </div>
  )
}

export function LeadSheet({ id, onOpenChange, onStatus, actions }: {
  id: string | null
  onOpenChange: (v: boolean) => void
  /** Đổi trạng thái (cùng quy tắc ngày chốt như trang Tiềm năng) */
  onStatus: (l: Lead, status: string) => void
  actions: LeadActions
}) {
  const m = useM()
  const mut = useMutations()
  const panel = useStudentPanel()
  const l = id ? m.db.leads.find((x) => x.id === id && !x.deleted_at) : undefined
  const [note, setNote] = useState("")
  useEffect(() => setNote(l?.note ?? ""), [id, l?.note])
  const student = l ? m.db.students.find((s) => s.lead_id === l.id && !s.deleted_at) : undefined
  const phone = firstPhone(l?.phone)
  const sources = l?.source && !SOURCES.includes(l.source) ? [...SOURCES, l.source] : SOURCES
  const saveNote = () => {
    if (!l) return
    const v = note.normalize("NFC").replace(/[ \t]+/g, " ").trim()
    if (v !== (l.note ?? "")) void mut.patch("leads", l.id, { note: v }, "Đã lưu ghi chú")
  }

  return (
    <Sheet open={!!l} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="gap-0 bg-surface p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        {l ? (
          <>
            <SheetHeader className="gap-3 border-b border-border px-5 pt-5 pb-4">
              <div className="flex items-center gap-3 pr-8">
                <PersonAvatar name={l.name} seed={l.id} size={52} className="ring-4 ring-gold/15" />
                <div className="min-w-0">
                  <SheetTitle className="text-lg font-semibold text-balance">{l.name}</SheetTitle>
                  <SheetDescription asChild>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                      <Subject name={l.subject || "Chưa rõ môn"} className="text-foreground" />
                      {l.parent ? <span>· PH: {l.parent}</span> : null}
                    </div>
                  </SheetDescription>
                </div>
              </div>
              {phone ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button asChild>
                    <a href={telHref(phone)}>
                      <Phone /> Gọi {phoneFmt(phone)}
                    </a>
                  </Button>
                  <Button asChild>
                    <a href={zaloHref(phone)} target="_blank" rel="noopener noreferrer">
                      <PlatformIcon name="Zalo" size={18} /> Nhắn Zalo
                    </a>
                  </Button>
                </div>
              ) : null}
            </SheetHeader>

            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
              <Row label="Trạng thái">
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-border-strong bg-surface p-1 sm:grid-cols-4" role="radiogroup" aria-label="Trạng thái">
                  {LEAD_STATUSES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={l.status === s}
                      onClick={() => l.status !== s && onStatus(l, s)}
                      className={cn(
                        "min-h-9 cursor-pointer rounded-lg px-2 text-xs leading-tight font-medium transition-colors",
                        l.status === s ? STATUS_ON[s] : "text-muted hover:bg-item-hover hover:text-foreground",
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </Row>

              {student ? (
                <button
                  type="button"
                  onClick={() => panel.open(student.id)}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--success)]/30 bg-[var(--success-bg)] px-3 py-2.5 text-left text-sm text-[var(--success)] hover:underline"
                >
                  <UserCheck className="size-5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">Đã thành học viên{student.code ? ` · mã ${student.code}` : ""}. Xem hồ sơ</span>
                </button>
              ) : !l.converted ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button variant="outline" onClick={() => actions.onTrial?.(l)}>
                    <Sparkles /> Xếp học thử
                  </Button>
                  <Button variant={l.status === "Thành công" ? "default" : "outline"} onClick={() => actions.onConvert(l)}>
                    <UserPlus /> Chuyển thành học viên
                  </Button>
                </div>
              ) : null}
              {trialsOf(l).length ? (
                <Row label="Học thử miễn phí">
                  <TrialHistory lead={l} />
                </Row>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Row label="Người tư vấn, chốt">
                  <Select value={l.advisor || NONE} onValueChange={(v) => void mut.patch("leads", l.id, { advisor: v === NONE ? "" : v })}>
                    <SelectTrigger className={cn("w-full", !l.advisor && "border-[var(--warning)]/40 text-[var(--warning)]")} aria-label="Người tư vấn">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Chưa có tư vấn</SelectItem>
                      {peopleOptions(m, true, l.advisor).map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Row>
                <Row label="Nguồn">
                  <Select value={l.source || NONE} onValueChange={(v) => void mut.patch("leads", l.id, { source: v === NONE ? "" : v })}>
                    <SelectTrigger className={cn("w-full", !l.source && "border-[var(--warning)]/40 text-[var(--warning)]")} aria-label="Nguồn">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Chưa rõ nguồn</SelectItem>
                      {sources.map((s) => (
                        <SelectItem key={s} value={s}>
                          <PlatformIcon name={s} />
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Row>
                <Row label="Hẹn gọi lại, học thử">
                  <DatePicker value={l.follow_up_date} onChange={(v) => void mut.patch("leads", l.id, { follow_up_date: v || null })} allowClear placeholder="Chưa hẹn" />
                  <FollowUpBadge l={l} />
                </Row>
                <Row label="Ngày liên hệ">
                  <p className="flex h-10 items-center gap-2 text-sm">
                    <CalendarClock className="size-4 text-muted" aria-hidden />
                    {l.contact_date ? vd(l.contact_date) : "—"}
                    {l.converted_date ? <span className="text-muted">· chốt {vd(l.converted_date)}</span> : null}
                  </p>
                </Row>
              </div>

              <Row label="Ghi chú">
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} placeholder="Lý do chưa đăng ký, đã học thử…" className="min-h-28" />
                {clean(note) !== clean(l.note) ? <p className="text-xs text-muted">Tự lưu khi bấm ra ngoài ô.</p> : null}
              </Row>
            </div>

            <div className="flex items-center gap-2 border-t border-border px-5 py-4">
              <Button variant="ghost" className="text-[var(--danger)]" onClick={() => actions.onTrash(l)}>
                <Trash2 /> Xoá
              </Button>
              <Button className="ml-auto" onClick={() => actions.onEdit(l)}>
                <Pencil /> Sửa thông tin
              </Button>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
