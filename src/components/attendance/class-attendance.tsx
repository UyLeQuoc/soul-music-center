/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Điểm danh một buổi học, dùng chung cho trang Điểm danh (thẻ lớp) và Lịch học (bấm dòng lớp là mở ngay bên dưới).
   HV: [Có mặt] (trừ buổi, bấm lại để bỏ) · [Vắng ▾] Phép (không trừ) · Không phép (trừ buổi) · Học bù (trừ buổi).
   Lớp chưa ai điểm danh: một nút "Cả lớp có mặt".
   GV gói vào một dòng; [Sửa] mở ô đổi GV (dạy thay cho riêng ngày đó), Dạy bù / Vắng, giờ đến. Tự "Có dạy" khi có HV C/K/B. */
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Check, CheckCheck, ChevronDown, ChevronsDownUp, Clock, Pencil, Undo2, UserX, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Badge, TimeInput } from "@/components/common"
import { StudentLink, TrialTag } from "@/components/student-panel"
import { TrialRows } from "@/components/leads/trial"
import { trialsIn } from "@/lib/trials"
import { AddGuestButton, MakeupAction, joinsOf } from "@/components/attendance/makeup-action"
import { PersonAvatar } from "@/components/person-avatar"
import { MARK_LABEL, TEACHER_STATUS_LABEL } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { attendeeCount, classHours, classType, effectiveTeacherStatus, guestRows, lateDeduction, lateMinutes, payMinutes, sessionTeacherId, type Model } from "@/lib/domain"
import { money, pad, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow, MarkStatus, TeacherStatus } from "@/lib/types"
import { cn } from "@/lib/utils"
import { GOLD_BADGE, RemainingText } from "@/components/status-badges"

export const MARKS: { v: MarkStatus; label: string; on: string }[] = [
  { v: "P", label: MARK_LABEL.P, on: "border-transparent bg-[var(--success-bg)] text-[var(--success)]" },
  { v: "L", label: MARK_LABEL.L, on: "border-transparent bg-[var(--warning-bg)] text-[var(--warning)]" },
  { v: "A", label: MARK_LABEL.A, on: "border-transparent bg-[var(--error-bg)] text-[var(--error-strong)]" },
  { v: "B", label: MARK_LABEL.B, on: "border-transparent bg-gold/20 text-[#6b4e0f]" },
]
const T_STATUS: { v: TeacherStatus; label: string }[] = [
  { v: "P", label: "Có dạy" },
  { v: "M", label: "Dạy bù" },
  { v: "A", label: "Vắng" },
]
export { GOLD_BADGE, MARK_TONE } from "@/components/status-badges"

const nowHHMM = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Hai nút cho mỗi học viên: [Có mặt] (bấm lại để bỏ) và [Vắng ▾] (Phép · Không phép · Học bù). */
const ABSENT = MARKS.filter((o) => o.v !== "P")
const ABSENT_HINT: Record<string, string> = { L: "không trừ buổi", A: "vẫn trừ buổi", B: "trừ buổi" }
const MARK_BTN =
  "flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium whitespace-nowrap transition-colors sm:h-9 sm:min-w-[108px]"
const MARK_IDLE = "border-border-strong bg-surface text-foreground/75 hover:bg-button-hover hover:text-foreground"

function MarkControls({ name, cur, onSet }: { name: string; cur?: MarkStatus; onSet: (v: MarkStatus | null) => void }) {
  const absent = cur && cur !== "P" ? MARKS.find((o) => o.v === cur) : undefined
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0" role="group" aria-label={`Điểm danh ${name}`}>
      <button type="button" aria-pressed={cur === "P"} onClick={() => onSet(cur === "P" ? null : "P")} className={cn(MARK_BTN, cur === "P" ? MARKS[0].on : MARK_IDLE)}>
        <Check className="size-4" aria-hidden />
        {MARK_LABEL.P}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={cn(MARK_BTN, absent ? absent.on : MARK_IDLE)} aria-label={absent ? `${name}: ${absent.label}, bấm để đổi` : `${name} vắng`}>
            {absent ? absent.label : "Vắng"}
            <ChevronDown className="size-4 opacity-70" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {ABSENT.map((o) => (
            <DropdownMenuItem key={o.v} onSelect={() => onSet(o.v)} className="gap-2">
              <span className="min-w-0 flex-1">
                {o.label}
                <span className="block text-xs text-muted">{ABSENT_HINT[o.v]}</span>
              </span>
              {cur === o.v ? <Check className="size-4 shrink-0" aria-hidden /> : null}
            </DropdownMenuItem>
          ))}
          {cur ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onSet(null)}>
                <Undo2 /> Bỏ điểm danh
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** Ô "Tính lương … phút": trống = đủ buổi. Lưu khi rời ô hoặc Enter. */
function PayMinutesField({ id, value, full, onSave }: { id: string; value: number | null; full: number; onSave: (v: number | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (value == null ? "" : String(value))
  const commit = () => {
    if (draft == null) return
    const t = draft.replace(/\D/g, "")
    setDraft(null)
    const v = t === "" ? null : Math.min(Number(t), 600)
    if (v !== value) onSave(v)
  }
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted">
        Tính lương
      </Label>
      <div className="flex items-center gap-2">
        <div className="relative w-24">
          <Input
            id={id}
            inputMode="numeric"
            value={shown}
            placeholder={String(full)}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
            className="h-9 rounded-lg pr-11 tabular-nums"
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">phút</span>
        </div>
        {value != null ? (
          <Button size="sm" variant="ghost" onClick={() => onSave(null)}>
            Đủ buổi
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-pretty text-muted">
        {value != null ? `GV nhận lương ${value} phút cho buổi này (không trừ trễ, không tính 50%).` : `Trống = đủ buổi (${full} phút). GV đến mà học viên nghỉ, ngồi chờ 30 phút thì nhập 30.`}
      </p>
    </div>
  )
}

/** Giáo viên của buổi gói vào một dòng: "T. Tuân · Có dạy (tự động) · đến 17:32"; [Sửa] mở ô đổi GV, trạng thái, giờ đến. */
export function TeacherLine({ c, date }: { c: ClassRow; date: string }) {
  const m = useM()
  const mut = useMutations()
  const [open, setOpen] = useState(false)
  const s = m.session(date, c.id)
  const eff = effectiveTeacherStatus(m, date, c.id)
  const tid = sessionTeacherId(m, date, c)
  const teacher = m.teacher(tid)
  const scheduled = m.teacher(c.teacher_id)
  const off = s?.teacher_status === "A" && (s.teacher_id ?? c.teacher_id) === c.teacher_id
  const sub = !!(c.teacher_id && tid && tid !== c.teacher_id)
  const pm = payMinutes(s)
  const lm = pm != null ? 0 : lateMinutes(s, c)
  const solo = classType(c) === "g" && attendeeCount(m, date, c.id) === 1
  const ded = teacher ? lateDeduction(m.settings, lm, teacher, solo ? "1" : classType(c)) : 0
  const full = Math.round(classHours(c) * 60)
  /* Đặt số phút tính lương: GV chưa điểm danh thì tự ghi "Có dạy" (GV có đến). */
  const setPayMin = (v: number | null) => {
    const meta = { ...(s?.meta ?? {}) } as Record<string, unknown>
    if (v == null) delete meta.pay_min
    else meta.pay_min = v
    void setSession({ meta, ...(v != null && !s?.teacher_status && !eff ? { teacher_status: "P" as const } : {}) })
  }
  const auto = !!eff && !s?.teacher_status
  const teaching = eff === "P" || eff === "M"
  const setSession = (changes: Parameters<typeof mut.setSession>[4]) => mut.setSession(date, c.id, c.teacher_id, s, changes)
  const statusText = !eff ? "chưa điểm danh GV" : `${TEACHER_STATUS_LABEL[eff]}${auto ? " (tự động)" : ""}`
  const joined = joinsOf(c) ? m.cls(joinsOf(c)!) : undefined

  /* Học bù học chung một lớp: GV của lớp đó dạy, không tính lương riêng cho buổi bù. */
  if (joined && !tid)
    return (
      <div className="flex items-center gap-2.5 border-b border-border bg-table-head/60 px-4 py-2 sm:px-5">
        {m.teacher(sessionTeacherId(m, date, joined)) ? (
          <PersonAvatar name={m.teacher(sessionTeacherId(m, date, joined))!.name} seed={sessionTeacherId(m, date, joined)!} size={26} />
        ) : null}
        <p className="min-w-0 flex-1 text-sm text-pretty text-muted">
          Học chung lớp <span className="font-medium text-foreground">{m.teacher(sessionTeacherId(m, date, joined))?.name ?? "—"}</span> {joined.start_time} · không tính lương riêng
        </p>
      </div>
    )

  return (
    <div className={cn("flex items-center gap-2.5 border-b border-border px-4 py-2 sm:px-5", sub || off ? "bg-[var(--warning-bg)]/60" : "bg-table-head/60")}>
      {teacher && !off ? <PersonAvatar name={teacher.name} seed={teacher.id} size={26} /> : <UserX className="size-5 shrink-0 text-[var(--warning)]" aria-hidden />}
      <p className="min-w-0 flex-1 text-sm text-pretty">
        {off ? (
          <>
            <span className="font-medium text-[var(--warning)]">GV nghỉ</span>
            <span className="text-muted"> · lớp không có giáo viên{scheduled ? `, ${scheduled.name} không có lương buổi này` : ""}</span>
          </>
        ) : (
          <>
            <span className="font-medium">{teacher?.name ?? "Chưa có GV"}</span>
            <span className={cn(eff === "A" ? "text-[var(--error-strong)]" : "text-muted")}> · {statusText}</span>
            {pm != null ? <span className="font-medium text-foreground tabular-nums"> · tính lương {pm} phút</span> : null}
            {pm == null && (eff === "P" || eff === "M") && !c.is_makeup && solo ? (
              <span className="font-medium text-foreground"> · 1 HV học, tính lương 1/1</span>
            ) : null}
            {s?.arrival_time ? (
              <span className={cn("tabular-nums", lm > 0 ? "text-[var(--error-strong)]" : "text-muted")}>
                {" "}
                · đến {s.arrival_time}
                {lm > 0 ? `, trễ ${lm} phút${ded ? ` (trừ ${money(ded)})` : ""}` : ""}
              </span>
            ) : teaching && pm == null ? (
              <span className="text-muted"> · chưa ghi giờ đến</span>
            ) : null}
            {sub ? (
              <Badge tone="warning" className="ml-2 align-middle">
                Dạy thay {scheduled?.name ?? ""}
              </Badge>
            ) : null}
          </>
        )}
      </p>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant="ghost" className="shrink-0" aria-label={`Sửa giáo viên buổi ${c.start_time}`}>
            <Pencil /> Sửa
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="flex w-80 flex-col gap-3 p-4">
          <div>
            <p className="text-sm font-semibold">Giáo viên buổi này</p>
            <p className="text-xs text-muted">Chỉ đổi cho ngày {vd(date)}, lịch các tuần khác giữ nguyên.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted">Người đứng lớp</Label>
            <Select
              value={off ? "__off" : tid || "__none"}
              onValueChange={(v) => {
                if (v === "__off") void setSession({ teacher_id: c.teacher_id, teacher_status: "A" })
                else void setSession({ teacher_id: v === "__none" ? null : v, teacher_status: s?.teacher_status === "A" ? "" : s?.teacher_status })
              }}
            >
              <SelectTrigger className={cn("w-full", (sub || off) && "border-[var(--warning)] text-[var(--warning)]")} aria-label="Giáo viên đứng lớp">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">Chưa có GV</SelectItem>
                {m.teachers.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                    {t.id === c.teacher_id ? " (theo lịch)" : ""}
                  </SelectItem>
                ))}
                <SelectSeparator />
                <SelectItem value="__off">Nghỉ, không có GV</SelectItem>
              </SelectContent>
            </Select>
            {sub ? <p className="text-xs text-[var(--warning)]">{teacher?.name} dạy thay cho {scheduled?.name ?? "GV theo lịch"}.</p> : null}
          </div>
          {!off ? (
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs text-muted">Trạng thái GV</Label>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-border-strong bg-surface p-1" role="group" aria-label="Điểm danh giáo viên">
                {T_STATUS.map((o) => {
                  const active = eff === o.v
                  return (
                    <button
                      key={o.v}
                      type="button"
                      aria-pressed={active}
                      onClick={() => void setSession({ teacher_status: s?.teacher_status === o.v ? "" : o.v })}
                      className={cn(
                        "h-8 cursor-pointer rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors",
                        active
                          ? o.v === "A"
                            ? "bg-[var(--error-bg)] text-[var(--error-strong)]"
                            : "bg-[var(--success-bg)] text-[var(--success)]"
                          : "text-muted hover:bg-item-hover hover:text-foreground",
                      )}
                    >
                      {o.label}
                    </button>
                  )
                })}
              </div>
              {auto ? <p className="text-xs text-muted">Tự tính "Có dạy" vì có học viên đi học.</p> : null}
            </div>
          ) : null}
          {!off ? <PayMinutesField key={`${date}|${c.id}|${pm}`} id={`pay-${c.id}`} value={pm} full={full} onSave={setPayMin} /> : null}
          {teaching ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`arr-${c.id}`} className="text-xs text-muted">
                Giờ GV đến
              </Label>
              <div className="flex items-center gap-2">
                <TimeInput id={`arr-${c.id}`} value={s?.arrival_time ?? ""} onChange={(v) => void setSession({ arrival_time: v })} placeholder={c.start_time} className="h-9 w-24 rounded-lg" />
                <Button size="sm" variant="outline" onClick={() => void setSession({ arrival_time: nowHHMM() })}>
                  <Clock /> Bây giờ
                </Button>
              </div>
              {s?.arrival_time ? (
                lm > 0 ? (
                  <Badge tone="danger" className="w-fit">
                    Trễ {lm} phút{ded ? ` · trừ ${money(ded)}` : " · trong thời gian miễn trừ"}
                  </Badge>
                ) : (
                  <Badge tone="success" className="w-fit">
                    Đúng giờ
                  </Badge>
                )
              ) : null}
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
    </div>
  )
}

/** Học viên còn học của lớp (bỏ người đã xoá). */
export const classStudents = (m: Model, c: ClassRow) => c.student_ids.map((id) => m.student(id)).filter((x): x is NonNullable<typeof x> => !!x && !x.deleted_at)

/** Người điểm danh của một buổi: học viên của lớp, rồi học viên học bù học chung buổi đó (điểm danh trên lịch học bù của họ). */
export function sessionPeople(m: Model, date: string, c: ClassRow) {
  const own = classStudents(m, c).map((s) => ({ s, classId: c.id, guest: undefined as ClassRow | undefined }))
  const guests = c.is_makeup
    ? []
    : guestRows(m, date, c.id).flatMap((g) => classStudents(m, g).map((s) => ({ s, classId: g.id, guest: g as ClassRow | undefined })))
  return [...own, ...guests]
}

/** Tiến độ điểm danh một buổi: đã điểm bao nhiêu / tổng HV (kể cả học bù); lớp không HV thì xong khi đã điểm danh GV. */
export function classProgress(m: Model, date: string, c: ClassRow) {
  const people = sessionPeople(m, date, c)
  const done = people.filter((x) => m.marks(date, x.classId).has(x.s.id)).length
  const complete = people.length ? done === people.length : !!effectiveTeacherStatus(m, date, c.id)
  return { total: people.length, done, complete }
}

/** Phần điểm danh của một buổi: dòng GV, mỗi HV hai nút, chân "Cả lớp có mặt". */
export function ClassAttendance({ c, date, onTouch, onCollapse, className }: {
  c: ClassRow
  date: string
  /** Gọi khi bấm điểm danh (trang Điểm danh dùng để giữ thẻ mở) */
  onTouch?: () => void
  /** Có thì hiện nút "Thu gọn" khi cả lớp đã điểm danh */
  onCollapse?: () => void
  className?: string
}) {
  const m = useM()
  const mut = useMutations()
  const people = sessionPeople(m, date, c)
  const markOf = (x: (typeof people)[number]) => m.marks(date, x.classId).get(x.s.id)
  const done = people.filter((x) => markOf(x)).length
  const group = !c.is_makeup && classType(c) === "g"
  const markRest = () => {
    onTouch?.()
    const rest = people.filter((x) => !markOf(x))
    for (const cid of new Set(rest.map((x) => x.classId)))
      void mut.setMarks(date, cid, rest.filter((x) => x.classId === cid).map((x) => x.s.id), "P")
  }
  return (
    <div className={className}>
      <TeacherLine c={c} date={date} />

      {people.length ? (
        <ul className="divide-y divide-border">
          {people.map((x) => {
            const rem = m.remaining.get(x.s.id) ?? 0
            const cur = markOf(x)
            return (
              <li key={`${x.classId}|${x.s.id}`} className={cn("flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:px-5", x.guest && "bg-gold/5")}>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <StudentLink id={x.s.id} name={x.s.name} avatar={30} className="min-h-6 text-sm" />
                  {x.guest ? <Badge className={GOLD_BADGE}>Học bù buổi này</Badge> : <TrialTag id={x.s.id} />}
                  <RemainingText n={rem} className="text-xs" />
                  {!x.guest && cur === "L" ? <MakeupAction studentId={x.s.id} cls={c} date={date} /> : null}
                  {x.guest && !cur ? (
                    <button
                      type="button"
                      onClick={() => {
                        const g = x.guest!
                        if (g.student_ids.length > 1) void mut.patch("classes", g.id, { student_ids: g.student_ids.filter((id) => id !== x.s.id) }, "Đã bỏ học bù")
                        else void mut.trash("classes", g.id, "lịch học bù")
                      }}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs font-medium text-muted hover:bg-item-hover hover:text-foreground"
                      aria-label={`Bỏ học bù của ${x.s.name}`}
                    >
                      <X className="size-3.5" aria-hidden /> Bỏ
                    </button>
                  ) : null}
                </div>
                <MarkControls
                  name={x.s.name}
                  cur={cur}
                  onSet={(v) => {
                    onTouch?.()
                    void mut.setMark(date, x.classId, x.s.id, v)
                  }}
                />
              </li>
            )
          })}
        </ul>
      ) : trialsIn(m, date, c.id).length ? null : (
        <p className="px-4 py-3 text-sm text-muted sm:px-5">Lớp chưa có học viên. Thêm học viên ở Lịch học (⋯ → Sửa buổi học).</p>
      )}
      <TrialRows c={c} date={date} />

      {/* Lớp 1 học viên: nút Có mặt đã là "cả lớp", chỉ hiện chân khi đã điểm danh (để thu gọn). Lớp nhóm luôn có chân (nút Học bù). */}
      {group || people.length > 1 || (done > 0 && onCollapse) ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5 sm:px-5">
          {group ? <AddGuestButton host={c} date={date} /> : null}
          {!people.length ? null : done === 0 ? (
            <>
              <span className="hidden text-sm text-muted sm:inline">Chưa điểm danh · {people.length} học viên</span>
              <Button variant="default" className="w-full sm:ml-auto sm:w-auto" onClick={markRest}>
                <CheckCheck /> {people.length > 1 ? "Cả lớp có mặt" : "Có mặt"}
              </Button>
            </>
          ) : (
            <>
              <span className="text-sm text-muted tabular-nums">
                Đã điểm danh <span className="font-medium text-foreground">{done}/{people.length}</span>
              </span>
              {done < people.length ? (
                <Button size="sm" variant="ghost" className="ml-auto" onClick={markRest}>
                  <CheckCheck /> Còn lại có mặt
                </Button>
              ) : onCollapse ? (
                <Button size="sm" variant="ghost" className="ml-auto" onClick={onCollapse}>
                  <ChevronsDownUp /> Thu gọn
                </Button>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
