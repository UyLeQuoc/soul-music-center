/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Học thử miễn phí (Hoan 02/12/2026): xếp khách tiềm năng vào một buổi học mà không tạo học viên.
   - TrialDialog: gợi ý lớp nhóm cùng nhạc cụ còn chỗ 14 ngày tới (bấm một lần là xong), hoặc buổi riêng chọn giờ + GV.
   - TrialRows: khách học thử hiện trong khung điểm danh của buổi đó, bấm "Đến" / "Không đến".
   - TrialHistory: lịch học thử trong hồ sơ khách (Tiềm năng). Học xong buổi tự rời lịch, lịch sử vẫn còn. */
import { useMemo, useState } from "react"
import { CalendarPlus, Check, Phone, Sparkles, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/common"
import { FormDialog } from "@/components/form-dialog"
import { PersonAvatar } from "@/components/person-avatar"
import { makeupRow } from "@/components/schedule/class-form"
import { useCurrentMaker } from "@/components/fees/invoice-forms"
import { ROOMS, SUBJECTS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { byName, DAYS_SHORT, parseDate, phoneFmt, shiftDate, today, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { instrumentOf, rankTeachers, toMin } from "@/lib/staff-ops"
import { trialSlots, trialsIn, trialsOf, type Trial } from "@/lib/trials"
import type { ClassRow, Lead } from "@/lib/types"
import { cn } from "@/lib/utils"

const dayShort = (d: string) => `${DAYS_SHORT[parseDate(d).getDay()]} ${vdShort(d)}`
export const TRIAL_BADGE = "bg-[#e3ebfa] text-[#23407a]"

function useTrialWrite() {
  const m = useM()
  const mut = useMutations()
  const maker = useCurrentMaker()
  /** Ghi danh sách học thử của khách (mới nhất từ model, tránh ghi đè). */
  const write = (leadId: string, f: (list: Trial[]) => Trial[], extra: Partial<Lead> = {}, ok?: string) => {
    const l = m.db.leads.find((x) => x.id === leadId)
    if (!l) return Promise.resolve()
    return mut.patch("leads", l.id, { meta: { ...(l.meta ?? {}), trials: f(trialsOf(l)) }, ...extra }, ok)
  }
  return { m, mut, maker, write }
}

/** Xếp học thử cho một khách. */
export function TrialDialog({ lead, open, onOpenChange }: { lead: Lead; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { m, mut, maker, write } = useTrialWrite()
  const [any, setAny] = useState(false)
  const [own, setOwn] = useState(false)
  const [busy, setBusy] = useState("")
  const from = today()
  const list = useMemo(() => (open ? trialSlots(m, lead.subject, from, any) : []), [open, m, lead.subject, from, any])
  const want = lead.subject ? instrumentOf(lead.subject) : ""

  const book = async (t: Omit<Trial, "id" | "came" | "by" | "at">, label: string) => {
    const trial: Trial = { ...t, id: crypto.randomUUID(), came: null, by: maker, at: new Date().toISOString() }
    const extra: Partial<Lead> = {}
    // Hẹn ngày học thử để hiện ở "Khách cần gọi" đúng ngày; khách mới chuyển sang "Đang tư vấn".
    if (!lead.follow_up_date || lead.follow_up_date > t.date || lead.follow_up_date < today()) extra.follow_up_date = t.date
    if (lead.status === "Chưa phản hồi") extra.status = "Đang tư vấn"
    await write(lead.id, (x) => [...x, trial], extra)
    toast.success(`Đã xếp học thử cho ${lead.name}: ${label}`)
    onOpenChange(false)
  }
  const pick = async (s: (typeof list)[number]) => {
    setBusy(`${s.date}|${s.c.id}`)
    try {
      await book({ date: s.date, class_id: s.c.id, start: s.c.start_time, end: s.c.end_time }, `${dayShort(s.date)} ${s.c.start_time}`)
    } finally {
      setBusy("")
    }
  }

  return (
    <>
      <Dialog open={open && !own} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Xếp học thử cho {lead.name}</DialogTitle>
            <DialogDescription className="text-pretty">
              Học thử miễn phí, không cần tạo học viên. Khách hiện trong lớp đúng buổi đó, học xong tự rời lịch.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">{any || !want ? "Mọi lớp nhóm còn chỗ" : `Lớp ${want} nhóm còn chỗ`} · 14 ngày tới</span>
            {want ? (
              <button type="button" className="ml-auto cursor-pointer text-sm font-medium text-primary hover:underline" onClick={() => setAny(!any)}>
                {any ? `Chỉ lớp ${want}` : "Xem mọi môn"}
              </button>
            ) : null}
          </div>
          <div className="-mx-1 min-h-0 overflow-y-auto px-1">
            {list.length ? (
              <ul className="flex flex-col gap-1.5">
                {list.map((s) => {
                  const t = m.teacher(s.teacherId)
                  const k = `${s.date}|${s.c.id}`
                  return (
                    <li key={k}>
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => void pick(s)}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-border px-2.5 py-2 text-left text-sm transition-colors hover:bg-item-hover disabled:opacity-60"
                      >
                        <span className="w-[86px] shrink-0 font-medium tabular-nums">
                          {dayShort(s.date)}
                          <span className="block text-xs font-normal text-muted">
                            {s.c.start_time}–{s.c.end_time}
                          </span>
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col text-xs">
                          <span className="truncate font-medium text-foreground">{s.c.subject}</span>
                          <span className="flex items-center gap-1.5 truncate text-foreground/70">
                            {t ? <PersonAvatar name={t.name} seed={t.id} size={16} /> : null}
                            {t?.name ?? "Chưa có GV"}
                          </span>
                        </span>
                        <Badge tone="success" className="shrink-0">
                          {busy === k ? "Đang xếp…" : `còn ${s.free}`}
                        </Badge>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-border-strong px-3 py-4 text-center text-sm text-pretty text-muted">
                Không có lớp nhóm {want && !any ? want : ""} nào còn chỗ trong 14 ngày tới. Xếp buổi riêng với GV.
              </p>
            )}
          </div>
          <Button variant={list.length ? "outline" : "default"} onClick={() => setOwn(true)}>
            <CalendarPlus /> Buổi riêng, tự chọn giờ và GV…
          </Button>
        </DialogContent>
      </Dialog>
      <OwnTrialForm
        lead={lead}
        open={open && own}
        onOpenChange={(v) => {
          setOwn(v)
          if (!v) onOpenChange(false)
        }}
        onBook={async (v) => {
          const subject = String(v.subject)
          const saved = (await mut.save(
            "classes",
            makeupRow({
              subject,
              student_ids: [],
              teacher_id: String(v.teacher_id) || null,
              date: String(v.date),
              start_time: String(v.start_time),
              end_time: String(v.end_time),
              room: String(v.room ?? ""),
              note: `Học thử: ${lead.name}`,
              meta: { trial_lead: lead.id },
            }) as unknown as Record<string, unknown>,
          )) as { id: string }
          await book({ date: String(v.date), class_id: saved.id, start: String(v.start_time), end: String(v.end_time), own: true }, `${dayShort(String(v.date))} ${v.start_time} (buổi riêng)`)
        }}
      />
    </>
  )
}

function OwnTrialForm({ lead, open, onOpenChange, onBook }: { lead: Lead; open: boolean; onOpenChange: (v: boolean) => void; onBook: (v: Record<string, unknown>) => Promise<void> }) {
  const m = useM()
  const subject = SUBJECTS.includes(lead.subject) ? lead.subject : SUBJECTS.find((s) => lead.subject && s.startsWith(instrumentOf(lead.subject)) && s.includes("1/1")) ?? "Piano 1/1"
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Buổi học thử riêng · ${lead.name}`}
      description="Buổi một ngày có GV riêng. Khách đến thì GV được tính lương buổi này như lịch học bù."
      fields={[
        { key: "subject", label: "Môn", type: "select", options: SUBJECTS.map((s) => ({ value: s, label: s })), half: true },
        { key: "date", label: "Ngày", type: "date", required: true, half: true },
        { key: "start_time", label: "Từ", type: "time", required: true, half: true },
        { key: "end_time", label: "Đến", type: "time", required: true, half: true },
        {
          key: "teacher_id",
          label: "Giáo viên",
          required: true,
          render: ({ v, set, id }) => {
            const ok = /^\d{2}:\d{2}$/.test(String(v.start_time)) && /^\d{2}:\d{2}$/.test(String(v.end_time)) && !!v.date
            const fits = ok
              ? rankTeachers(m, { subject: String(v.subject), weekday: parseDate(String(v.date)).getDay(), date: String(v.date), start: String(v.start_time), end: String(v.end_time) })
              : m.teachers.slice().sort(byName).map((t) => ({ t, free: false, clash: undefined, teaches: false, window: undefined, noSchedule: false, score: 0 }))
            return (
              <div id={id} className="flex flex-col gap-1.5">
                {fits.slice(0, 6).map((f) => (
                  <button
                    key={f.t.id}
                    type="button"
                    aria-pressed={v.teacher_id === f.t.id}
                    onClick={() => set("teacher_id", f.t.id)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors",
                      v.teacher_id === f.t.id ? "border-primary/40 bg-primary-light font-medium" : "border-border-strong hover:bg-button-hover",
                    )}
                  >
                    <PersonAvatar name={f.t.name} seed={f.t.id} size={22} />
                    <span className="flex-1">{f.t.name}</span>
                    {ok ? (
                      <span className={cn("text-xs", f.clash ? "text-[var(--error-strong)]" : f.free ? "text-[var(--success)]" : "text-muted")}>
                        {f.clash ? `trùng lớp ${f.clash.start_time}` : f.free ? `rảnh ${f.window}` : f.noSchedule ? "chưa báo lịch rảnh" : "không rảnh"}
                        {f.teaches ? " · đúng môn" : ""}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            )
          },
        },
        { key: "room", label: "Phòng", type: "select", options: ROOMS.map((r) => ({ value: r, label: r })), advanced: true },
      ]}
      initial={{ subject, date: shiftDate(today(), 1), start_time: "17:00", end_time: "17:45", teacher_id: "", room: "Trong" }}
      onSubmit={async (v) => {
        if (toMin(String(v.end_time)) <= toMin(String(v.start_time))) return "Giờ kết thúc phải sau giờ bắt đầu"
        if (!v.teacher_id) return "Chọn giáo viên"
        await onBook(v)
      }}
      submitLabel="Xếp buổi học thử"
    />
  )
}

/** Khách học thử trong khung điểm danh một buổi. */
export function TrialRows({ c, date }: { c: ClassRow; date: string }) {
  const { m, mut, write } = useTrialWrite()
  const rows = trialsIn(m, date, c.id)
  if (!rows.length) return null
  const mark = async (lead: Lead, t: Trial, came: boolean | null) => {
    const extra: Partial<Lead> = {}
    // Có đến: hẹn gọi chốt hôm sau.
    if (came && (!lead.follow_up_date || lead.follow_up_date <= date)) extra.follow_up_date = shiftDate(date, 1)
    await write(lead.id, (x) => x.map((y) => (y.id === t.id ? { ...y, came } : y)), extra)
    // Buổi riêng: khách đến thì GV có dạy (có lương), không đến thì bỏ.
    if (t.own) {
      const s = m.session(date, c.id)
      if (came && !s?.teacher_status) await mut.setSession(date, c.id, c.teacher_id, s, { teacher_status: "P" })
      if (came === false && s?.teacher_status === "P") await mut.setSession(date, c.id, c.teacher_id, s, { teacher_status: "" })
    }
  }
  return (
    <ul className="divide-y divide-border border-t border-border">
      {rows.map(({ lead, trial }) => (
        <li key={trial.id} className="flex flex-col gap-2 bg-[#e3ebfa]/40 px-4 py-2.5 sm:flex-row sm:items-center sm:px-5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <PersonAvatar name={lead.name} seed={lead.id} size={30} />
            <span className="text-sm font-medium">{lead.name}</span>
            <Badge className={TRIAL_BADGE}>
              <Sparkles className="size-3" aria-hidden /> Học thử miễn phí
            </Badge>
            {lead.phone ? (
              <a href={`tel:${lead.phone.split(",")[0].replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground">
                <Phone className="size-3" aria-hidden /> {phoneFmt(lead.phone.split(",")[0])}
              </a>
            ) : null}
            {trial.came == null && date >= today() ? (
              <button
                type="button"
                onClick={() => {
                  void write(lead.id, (x) => x.filter((y) => y.id !== trial.id), {}, "Đã huỷ học thử")
                  if (trial.own) void mut.trash("classes", c.id, "buổi học thử")
                }}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs font-medium text-muted hover:bg-item-hover hover:text-foreground"
                aria-label={`Huỷ học thử của ${lead.name}`}
              >
                <X className="size-3.5" aria-hidden /> Huỷ
              </button>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:flex">
            <Button size="sm" variant={trial.came === true ? "default" : "outline"} className={cn(trial.came === true && "bg-[var(--success)] text-white hover:bg-[var(--success)]/90")} onClick={() => void mark(lead, trial, trial.came === true ? null : true)} aria-pressed={trial.came === true}>
              <Check /> Đến
            </Button>
            <Button size="sm" variant={trial.came === false ? "default" : "outline"} className={cn(trial.came === false && "bg-[var(--error-strong)] text-white hover:bg-[var(--error-strong)]/90")} onClick={() => void mark(lead, trial, trial.came === false ? null : false)} aria-pressed={trial.came === false}>
              <X /> Không đến
            </Button>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Lịch học thử trong hồ sơ khách. */
export function TrialHistory({ lead }: { lead: Lead }) {
  const { m, mut, write } = useTrialWrite()
  const list = trialsOf(lead).slice().sort((a, b) => b.date.localeCompare(a.date))
  if (!list.length) return null
  return (
    <ul className="flex flex-col gap-1.5">
      {list.map((t) => {
        const c = m.cls(t.class_id)
        const tch = c ? m.teacher(c.teacher_id) : undefined
        const past = t.date < today()
        return (
          <li key={t.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
            <Sparkles className="size-4 shrink-0 text-[#23407a]" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="font-medium tabular-nums">
                {dayShort(t.date)} {t.start}
              </span>
              <span className="text-muted">
                {" "}
                · {c?.subject ?? "Lớp đã xoá"}
                {t.own ? " (buổi riêng)" : ""}
                {tch ? ` · ${tch.name}` : ""}
              </span>
            </span>
            {t.came === true ? (
              <Badge tone="success">Đã đến</Badge>
            ) : t.came === false ? (
              <Badge tone="danger">Không đến</Badge>
            ) : past ? (
              <Badge tone="warning">Chưa điểm danh</Badge>
            ) : (
              <>
                <Badge className={TRIAL_BADGE}>Sắp tới</Badge>
                <button
                  type="button"
                  className="cursor-pointer text-xs font-medium text-muted hover:text-foreground"
                  onClick={() => {
                    void write(lead.id, (x) => x.filter((y) => y.id !== t.id), {}, "Đã huỷ học thử")
                    if (t.own && c) void mut.trash("classes", c.id, "buổi học thử")
                  }}
                >
                  Huỷ
                </button>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
