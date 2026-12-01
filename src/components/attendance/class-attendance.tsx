/* Điểm danh một buổi học, dùng chung cho trang Điểm danh (thẻ lớp) và Lịch học (bấm dòng lớp là mở ngay bên dưới).
   HV: [Có mặt] (trừ buổi, bấm lại để bỏ) · [Vắng ▾] Phép (không trừ) · Không phép (trừ buổi) · Học bù (trừ buổi).
   Lớp chưa ai điểm danh: một nút "Cả lớp có mặt".
   GV gói vào một dòng; [Sửa] mở ô đổi GV (dạy thay cho riêng ngày đó), Dạy bù / Vắng, giờ đến. Tự "Có dạy" khi có HV C/K/B. */
import { useState } from "react"
import { Check, CheckCheck, ChevronDown, ChevronsDownUp, Clock, Pencil, Undo2, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Badge, TimeInput } from "@/components/common"
import { StudentLink, TrialTag } from "@/components/student-panel"
import { MakeupAction, joinsOf } from "@/components/attendance/makeup-action"
import { PersonAvatar } from "@/components/person-avatar"
import { MARK_LABEL, TEACHER_STATUS_LABEL } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { classType, effectiveTeacherStatus, lateDeduction, lateMinutes, sessionTeacherId, type Model } from "@/lib/domain"
import { money, pad, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow, MarkStatus, TeacherStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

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
export const MARK_TONE = { P: "success", L: "warning", A: "danger", B: "primary" } as const
/** Vàng kim thương hiệu cho trạng thái tích cực (Học bù, Đang học) để không lẫn với đỏ của lỗi / Không phép. */
export const GOLD_BADGE = "bg-gold/20 text-[#6b4e0f]"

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
  const lm = lateMinutes(s, c)
  const ded = teacher ? lateDeduction(m.settings, lm, teacher, classType(c)) : 0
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
            {s?.arrival_time ? (
              <span className={cn("tabular-nums", lm > 0 ? "text-[var(--error-strong)]" : "text-muted")}>
                {" "}
                · đến {s.arrival_time}
                {lm > 0 ? `, trễ ${lm} phút${ded ? ` (trừ ${money(ded)})` : ""}` : ""}
              </span>
            ) : teaching ? (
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

/** Tiến độ điểm danh một buổi: đã điểm bao nhiêu / tổng HV; lớp không HV thì xong khi đã điểm danh GV. */
export function classProgress(m: Model, date: string, c: ClassRow) {
  const students = classStudents(m, c)
  const marks = m.marks(date, c.id)
  const done = students.filter((x) => marks.has(x.id)).length
  const complete = students.length ? done === students.length : !!effectiveTeacherStatus(m, date, c.id)
  return { total: students.length, done, complete }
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
  const marks = m.marks(date, c.id)
  const students = classStudents(m, c)
  const done = students.filter((x) => marks.has(x.id)).length
  const markRest = () => {
    onTouch?.()
    void mut.setMarks(date, c.id, students.filter((x) => !marks.has(x.id)).map((x) => x.id), "P")
  }
  return (
    <div className={className}>
      <TeacherLine c={c} date={date} />

      {students.length ? (
        <ul className="divide-y divide-border">
          {students.map((x) => {
            const rem = m.remaining.get(x.id) ?? 0
            return (
              <li key={x.id} className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:px-5">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <StudentLink id={x.id} name={x.name} avatar={30} className="min-h-6 text-sm" />
                  <TrialTag id={x.id} />
                  <span className={cn("shrink-0 text-xs tabular-nums", rem <= 1 ? "font-medium text-[var(--error-strong)]" : "text-muted")}>còn {rem} buổi</span>
                  {marks.get(x.id) === "L" ? <MakeupAction studentId={x.id} cls={c} date={date} /> : null}
                </div>
                <MarkControls
                  name={x.name}
                  cur={marks.get(x.id)}
                  onSet={(v) => {
                    onTouch?.()
                    void mut.setMark(date, c.id, x.id, v)
                  }}
                />
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-muted sm:px-5">Lớp chưa có học viên. Thêm học viên ở Lịch học (⋯ → Sửa buổi học).</p>
      )}

      {/* Lớp 1 học viên: nút Có mặt đã là "cả lớp", chỉ hiện chân khi đã điểm danh (để thu gọn). */}
      {students.length > 1 || (done > 0 && onCollapse) ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5 sm:px-5">
          {done === 0 ? (
            <>
              <span className="hidden text-sm text-muted sm:inline">Chưa điểm danh · {students.length} học viên</span>
              <Button variant="default" className="w-full sm:ml-auto sm:w-auto" onClick={markRest}>
                <CheckCheck /> Cả lớp có mặt
              </Button>
            </>
          ) : (
            <>
              <span className="text-sm text-muted tabular-nums">
                Đã điểm danh <span className="font-medium text-foreground">{done}/{students.length}</span>
              </span>
              {done < students.length ? (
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
