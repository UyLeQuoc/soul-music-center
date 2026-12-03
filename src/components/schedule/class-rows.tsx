/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Dòng lớp trong ngày (bảng như lịch Excel cũ ở màn rộng, danh sách ở màn hẹp) + khung điểm danh mở ngay dưới dòng.
   Dùng chung cho Lịch học (mỗi thứ một card) và Điểm danh (một ngày), để hai trang trông và bấm giống hệt nhau.
   useClassActions: menu ⋯ của dòng (đổi GV ngày đó, ghi chú, sửa, xoá) kèm các hộp thoại của nó. */
import { Fragment, useState, type MouseEvent, type ReactNode } from "react"
import { toast } from "sonner"
import { AlertTriangle, Check, ChevronDown, ClipboardCheck, Clock, MoreHorizontal, Pencil, Repeat2, StickyNote, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Badge, Subject, Td, Th } from "@/components/common"
import { FormDialog, type Values } from "@/components/form-dialog"
import { ClassFormDialog } from "@/components/schedule/class-form"
import { MakeupBadge } from "@/components/schedule/shared"
import { ClassAttendance, classProgress } from "@/components/attendance/class-attendance"
import { useNow } from "@/components/overview/use-now"
import { AvatarStack, StudentLink, TrialTag } from "@/components/student-panel"
import { seatsOn, trialsIn } from "@/lib/trials"
import { useMutations } from "@/lib/data"
import { capacity, classLevel, freeSlots, guestRows, movedFrom, sessionTeacherId, studentNames, type Model } from "@/lib/domain"
import { DAYS, byName, parseDate, timeToMin, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

/* ---------- Trùng GV trong một ngày ----------
   Không báo trùng phòng: một phòng (VD Sảnh) có thể dạy nhiều lớp cùng giờ (Hoan dặn bỏ, 01/12/2026). */
export type Clash = { teacher: boolean }
const minOf = (t: string) => timeToMin(t) ?? 0
const overlaps = (a: ClassRow, b: ClassRow) => minOf(a.start_time) < minOf(b.end_time) && minOf(b.start_time) < minOf(a.end_time)
/** GV thật sự đứng lớp ngày đó; null nếu lớp nghỉ (GV nghỉ, không có GV). */
export function dayTeacher(m: Model, date: string, c: ClassRow) {
  const r = m.session(date, c.id)
  const off = !!r && r.teacher_status === "A" && (r.teacher_id ?? null) === (c.teacher_id ?? null)
  return off ? null : sessionTeacherId(m, date, c)
}
export const joins = (c: ClassRow) => (c.meta as { joins?: string } | null)?.joins
export function dayClashes(m: Model, date: string, list: ClassRow[]) {
  const out = new Map<string, Clash>()
  let teacherPairs = 0
  const get = (id: string) => out.get(id) ?? (out.set(id, { teacher: false }), out.get(id)!)
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]
      const b = list[j]
      if (!overlaps(a, b)) continue
      // Học bù "học chung" một lớp còn chỗ (meta.joins): cùng GV là đúng, không phải trùng.
      if (joins(a) === b.id || joins(b) === a.id) continue
      const ta = dayTeacher(m, date, a)
      if (ta && ta === dayTeacher(m, date, b)) {
        get(a.id).teacher = get(b.id).teacher = true
        teacherPairs++
      }
    }
  }
  return { byClass: out, teacherPairs }
}
export function ClashBadges({ clash }: { clash?: Clash }) {
  if (!clash?.teacher) return null
  return (
    <>
      {clash.teacher ? (
        <Badge tone="warning">
          <AlertTriangle className="size-3" aria-hidden /> Trùng GV
        </Badge>
      ) : null}
    </>
  )
}

/* ---------- GV theo ngày: chỉ chữ + nhãn; đổi trong menu ⋯ ---------- */
/** GV đứng lớp ngày đó so với lịch: nghỉ (không có GV), dạy thay, hoặc theo lịch. */
export function dayTeacherInfo(m: Model, date: string, c: ClassRow) {
  const r = m.session(date, c.id)
  const off = !!r && r.teacher_status === "A" && (r.teacher_id ?? null) === (c.teacher_id ?? null)
  const cur = r?.teacher_id || c.teacher_id || ""
  const sub = !off && !!(cur && c.teacher_id && cur !== c.teacher_id)
  return { r, off, cur, sub }
}

export function TeacherText({ c, date }: { c: ClassRow; date: string }) {
  const m = useM()
  const { off, cur, sub } = dayTeacherInfo(m, date, c)
  const t = m.teacher(cur)
  const joined = !t && joins(c) ? m.cls(joins(c)!) : undefined
  if (joined) return <span className="text-sm text-muted">Học chung lớp {m.teacher(dayTeacher(m, date, joined))?.name ?? ""}</span>
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <span className={cn("min-w-0 truncate text-sm", off && "text-muted line-through", !t && "text-muted")}>{t?.name ?? "Chưa có GV"}</span>
      {off ? <Badge tone="warning">GV nghỉ</Badge> : sub ? <Badge tone="warning">Dạy thay {m.teacher(c.teacher_id)?.name ?? ""}</Badge> : null}
    </span>
  )
}

/** "2/4 · còn 2 chỗ" — chỗ của lớp, đi cùng môn học như cột môn ở bảng cũ. */
/** Sĩ số buổi đó: tính cả học bù học chung và khách học thử của đúng ngày đang xem. */
export function SlotText({ c, date, readOnly }: { c: ClassRow; date?: string; readOnly?: boolean }) {
  const m = useM()
  if (c.is_makeup) return <span className="text-muted tabular-nums">{c.student_ids.length} HV</span>
  const s = date ? seatsOn(m, date, c) : { total: c.student_ids.length, guests: 0, trials: 0, free: freeSlots(c) }
  if (readOnly) {
    const extra = [s.guests ? `${s.guests} bù` : "", s.trials ? `${s.trials} thử` : ""].filter(Boolean).join(", ")
    return (
      <span className="whitespace-nowrap text-muted tabular-nums">
        {s.total} HV{extra ? ` (${extra})` : ""}
      </span>
    )
  }
  const n = s.total
  const cap = capacity(c)
  const f = s.free
  const extra = [s.guests ? `${s.guests} bù` : "", s.trials ? `${s.trials} thử` : ""].filter(Boolean).join(", ")
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className="text-muted">
        {n}/{cap}
        {extra ? ` (${extra})` : ""}
      </span>
      {f > 0 ? <span className="font-medium text-[var(--success)]"> · còn {f} chỗ</span> : <span className="text-muted"> · {c.is_full && cap - n > 0 ? "full" : "đầy"}</span>}
    </span>
  )
}

/** Nút điểm danh của dòng lớp: cho biết đã điểm danh chưa, bấm để mở / đóng khung điểm danh ngay dưới dòng. */
export function AttendanceToggle({ c, date, open, onToggle, className }: { c: ClassRow; date: string; open: boolean; onToggle: () => void; className?: string }) {
  const m = useM()
  const now = useNow()
  const { total, done, complete } = classProgress(m, date, c)
  const started = date < now.date || (date === now.date && (timeToMin(c.start_time) ?? 0) <= now.minutes)
  const [tone, icon, label] = complete
    ? ["border-transparent bg-[var(--success-bg)] text-[var(--success)]", <Check key="i" aria-hidden />, "Đã xong"]
    : done
      ? ["border-transparent bg-[var(--warning-bg)] text-[var(--warning)]", <ClipboardCheck key="i" aria-hidden />, `${done}/${total}`]
      : started
        ? ["border-[var(--warning)]/45 bg-surface text-[var(--warning)] hover:bg-[var(--warning-bg)]", <ClipboardCheck key="i" aria-hidden />, "Điểm danh"]
        : ["border-border-strong bg-surface text-foreground/75 hover:bg-button-hover hover:text-foreground", <ClipboardCheck key="i" aria-hidden />, "Điểm danh"]
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={`${open ? "Đóng" : "Mở"} điểm danh ${c.subject} ${c.start_time}${complete ? ", đã điểm danh xong" : done ? `, đã điểm danh ${done}/${total}` : ""}`}
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      className={cn(
        "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium whitespace-nowrap transition-colors max-sm:h-10 [&_svg]:size-4 [&_svg]:shrink-0",
        tone,
        open && "ring-2 ring-primary/25",
        className,
      )}
    >
      {icon}
      <span className="tabular-nums">{label}</span>
      <ChevronDown className={cn("opacity-60 transition-transform duration-200", open && "rotate-180")} aria-hidden />
    </button>
  )
}

/** Bấm vào dòng (trừ khi bấm nút, tên học viên, menu) cũng mở / đóng điểm danh. */
export const rowClick = (toggle: () => void) => (e: MouseEvent) => {
  if ((e.target as HTMLElement).closest("button,a,input,select,textarea,[role=menuitem],[role=dialog],[role=listbox]")) return
  if (window.getSelection()?.toString()) return
  toggle()
}

/** Một nút ⋯ cho mỗi buổi: đổi GV đúng ngày đó, ghi chú, sửa, xoá. */
export function ClassMenu({ c, date, onEdit, onTeacher, onNote, onTime }: { c: ClassRow; date: string; onEdit: () => void; onTeacher: () => void; onNote: () => void; onTime: () => void }) {
  const mut = useMutations()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác: ${c.subject} ${c.start_time}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onSelect={onTeacher}>
          <Repeat2 /> Đổi GV ngày {vdShort(date)}…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onTime}>
          <Clock /> Đổi giờ ngày {vdShort(date)}…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onNote}>
          <StickyNote /> {c.note ? "Sửa ghi chú…" : "Ghi chú…"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Sửa buổi học
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("classes", c.id, "buổi học")}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Tên học viên của lớp, mỗi tên bấm được để mở hồ sơ. */
/** Tên học viên của lớp; có `date` thì kèm học viên học bù học chung buổi đó ("+ Tên · bù"). */
export function StudentLinks({ c, sep = " - ", date }: { c: ClassRow; sep?: string; date?: string }) {
  const m = useM()
  const ids = c.student_ids.filter((id) => m.student(id))
  const guests = date && !c.is_makeup ? [...new Set(guestRows(m, date, c.id).flatMap((x) => x.student_ids))].filter((id) => m.student(id)) : []
  const trials = date || c.makeup_date ? trialsIn(m, date ?? c.makeup_date ?? "", c.id) : []
  if (!ids.length && !guests.length && !trials.length) return <span className="font-normal text-muted">Chưa có học viên</span>
  return (
    <>
      {ids.map((id, i) => (
        <Fragment key={id}>
          {i ? sep : null}
          <StudentLink id={id} className="inline" />
          <TrialTag id={id} />
        </Fragment>
      ))}
      {guests.map((id, i) => (
        <Fragment key={`g-${id}`}>
          {ids.length || i ? sep : null}
          <StudentLink id={id} className="inline" />
          <span className="ml-1 inline-flex rounded-md bg-gold/20 px-1 align-middle text-[11px] font-medium text-[#6b4e0f]">bù</span>
        </Fragment>
      ))}
      {trials.map(({ lead }, i) => (
        <Fragment key={`t-${lead.id}`}>
          {ids.length || guests.length || i ? sep : null}
          <span>{lead.name}</span>
          <span className="ml-1 inline-flex rounded-md bg-[#e3ebfa] px-1 align-middle text-[11px] font-medium text-[#23407a]">thử</span>
        </Fragment>
      ))}
    </>
  )
}

export function NoteText({ c }: { c: ClassRow }) {
  if (!c.note) return null
  return (
    <p className="flex items-start gap-1.5 text-xs text-pretty text-foreground/75">
      <StickyNote className="mt-px size-3.5 shrink-0 text-muted" aria-hidden />
      {c.note}
    </p>
  )
}


/** Khung điểm danh mở ngay dưới dòng lớp (dùng chung phần điểm danh với trang Điểm danh). */
export function AttendancePanel({ c, date, onClose, onTouch }: { c: ClassRow; date: string; onClose: () => void; onTouch?: () => void }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <ClassAttendance c={c} date={date} onCollapse={onClose} onTouch={onTouch} />
    </div>
  )
}

/** Các lớp của một ngày: bảng (màn rộng, @4xl) hoặc danh sách (màn hẹp). Bấm dòng hay nút Điểm danh để mở khung ngay dưới.
    Đặt trong một khung có `@container`. `open` là các lớp đang mở; `extra` thêm nhãn riêng (VD Đang học). */
export function ClassRows({ date, list, open, onToggle, onTouch, menu, clashes, extra, readOnly }: {
  date: string
  list: ClassRow[]
  open: Set<string>
  onToggle: (id: string) => void
  /** Gọi khi bấm điểm danh trong khung (để trang giữ khung mở tới khi người dùng tự thu gọn) */
  onTouch?: (id: string) => void
  menu?: (c: ClassRow) => ReactNode
  clashes?: Map<string, Clash>
  extra?: (c: ClassRow) => ReactNode
  /** Chế độ chỉ xem (giáo viên): ẩn điểm danh, menu thao tác và không mở khung sửa khi bấm dòng */
  readOnly?: boolean
}) {
  const m = useM()
  const badges = (c: ClassRow) => {
    const x = extra?.(c)
    const moved = movedFrom(m, c)
    return x || moved || c.is_makeup || clashes?.get(c.id)?.teacher ? (
      <span className="mt-1 flex flex-wrap items-start gap-1">
        {x}
        {moved ? (
          <Badge tone="primary" className="font-normal">
            Đổi giờ · lịch {moved.start_time}
          </Badge>
        ) : null}
        <MakeupBadge c={c} />
        <ClashBadges clash={clashes?.get(c.id)} />
      </span>
    ) : null
  }
  return (
    <>
      {/* Màn rộng: bảng theo thứ tự cột của bảng lịch cũ — Học viên · Môn · Giờ · Phòng · Giáo viên — thêm cột Điểm danh. */}
      <div className="hidden @4xl:block">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr>
              <Th className="w-10 text-center">#</Th>
              <Th>Học viên</Th>
              <Th className="w-36">Môn học</Th>
              <Th className="w-28">Giờ học</Th>
              <Th className="w-24">Phòng</Th>
              <Th className="w-36">Giáo viên</Th>
              {!readOnly ? <Th className="w-36">Điểm danh</Th> : null}
              {!readOnly ? (
                <Th className="w-12">
                  <span className="sr-only">Thao tác</span>
                </Th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {list.map((c, i) => {
              const isOpen = !readOnly && open.has(c.id)
              return (
                <Fragment key={c.id}>
                  <tr
                    data-lop={c.id}
                    onClick={readOnly ? undefined : rowClick(() => onToggle(c.id))}
                    className={cn(
                      "scroll-mt-36 transition-colors [&>td]:align-top",
                      !readOnly && "cursor-pointer hover:bg-item-hover",
                      isOpen && "bg-item-hover [&>td]:border-b-0",
                    )}
                  >
                    <Td className="pt-3 text-center text-xs text-muted tabular-nums">{String(i + 1).padStart(2, "0")}</Td>
                    <Td className="min-w-0">
                      <p className="text-sm font-medium text-pretty">
                        <StudentLinks c={c} date={date} />
                      </p>
                      {c.note ? (
                        <div className="mt-1">
                          <NoteText c={c} />
                        </div>
                      ) : null}
                    </Td>
                    <Td>
                      <Subject name={c.subject} className="font-medium" />
                      <span className="mt-0.5 block text-xs text-pretty text-muted">
                        {classLevel(m, c) ? `${classLevel(m, c)} · ` : ""}
                        <SlotText c={c} date={date} readOnly={readOnly} />
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">
                      {c.start_time}–{c.end_time}
                      {badges(c)}
                    </Td>
                    <Td>{c.room || <span className="text-muted">—</span>}</Td>
                    <Td>
                      <TeacherText c={c} date={date} />
                    </Td>
                    {!readOnly ? (
                      <Td className="py-2">
                        <AttendanceToggle c={c} date={date} open={isOpen} onToggle={() => onToggle(c.id)} />
                      </Td>
                    ) : null}
                    {!readOnly ? (
                      <Td align="right" className="py-2">
                        {menu?.(c)}
                      </Td>
                    ) : null}
                  </tr>
                  {isOpen ? (
                    <tr>
                      <td colSpan={8} className="border-b border-border bg-item-hover px-4 pt-0 pb-4 sm:px-5">
                        <div className="ml-6 max-w-3xl">
                          <AttendancePanel c={c} date={date} onClose={() => onToggle(c.id)} onTouch={onTouch ? () => onTouch(c.id) : undefined} />
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Màn hẹp: danh sách dòng; bấm dòng hoặc nút Điểm danh để mở khung ngay bên dưới */}
      <ul className="divide-y divide-border @4xl:hidden">
        {list.map((c) => {
          const isOpen = !readOnly && open.has(c.id)
          return (
            <li key={c.id} data-lop={c.id} className={cn("scroll-mt-36", isOpen && "bg-item-hover")}>
              <div
                onClick={readOnly ? undefined : rowClick(() => onToggle(c.id))}
                className={cn("flex gap-3 px-4 py-3 sm:px-5", !readOnly && "cursor-pointer transition-colors hover:bg-item-hover")}
              >
                <span className="w-11 shrink-0 text-sm font-semibold tabular-nums">
                  {c.start_time}
                  <span className="block text-xs font-normal text-muted">{c.end_time}</span>
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex min-w-0 items-start gap-2">
                    <AvatarStack ids={[...c.student_ids, ...(c.is_makeup ? [] : guestRows(m, date, c.id).flatMap((x) => x.student_ids))]} size={22} max={3} />
                    <p className="min-w-0 flex-1 text-sm font-medium text-pretty">
                      <StudentLinks c={c} date={date} />
                    </p>
                    {!readOnly && menu ? <span className="-mt-1.5 -mr-2 shrink-0">{menu(c)}</span> : null}
                  </div>
                  {badges(c)}
                  <span className="text-xs text-pretty text-muted">
                    <Subject name={c.subject} className="text-foreground/85" />
                    {[classLevel(m, c), c.room ? `Phòng ${c.room}` : ""].filter(Boolean).map((x) => `\u00a0· ${x}`).join("")}
                    {"\u00a0· "}
                    <SlotText c={c} date={date} readOnly={readOnly} />
                  </span>
                  <NoteText c={c} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <TeacherText c={c} date={date} />
                    {!readOnly ? <AttendanceToggle c={c} date={date} open={isOpen} onToggle={() => onToggle(c.id)} /> : null}
                  </div>
                </div>
              </div>
              {isOpen ? (
                <div className="px-3 pb-3 sm:px-4">
                  <AttendancePanel c={c} date={date} onClose={() => onToggle(c.id)} onTouch={onTouch ? () => onTouch(c.id) : undefined} />
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Menu ⋯ của dòng lớp và các hộp thoại của nó (sửa buổi, đổi GV đúng một ngày, ghi chú). */
export function useClassActions() {
  const m = useM()
  const mut = useMutations()
  const [editing, setEditing] = useState<ClassRow | null | undefined>(undefined)
  const [prefill, setPrefill] = useState<Values | undefined>(undefined)
  const [teacherFor, setTeacherFor] = useState<{ c: ClassRow; date: string } | null>(null)
  const [noteFor, setNoteFor] = useState<ClassRow | null>(null)
  const [timeFor, setTimeFor] = useState<{ c: ClassRow; date: string } | null>(null)
  /** Đổi giờ học đúng một ngày (lịch cố định các tuần khác giữ nguyên). Trùng giờ cố định = bỏ đổi giờ. */
  const saveDayTime = async (v: Values): Promise<string | void> => {
    if (!timeFor) return
    const { date } = timeFor
    const c = m.cls(timeFor.c.id) ?? timeFor.c
    const start = String(v.start_time)
    const end = String(v.end_time)
    if ((timeToMin(end) ?? 0) <= (timeToMin(start) ?? 0)) return "Giờ kết thúc phải sau giờ bắt đầu"
    const r = m.session(date, c.id)
    const { time: _old, ...rest } = (r?.meta ?? {}) as Record<string, unknown>
    const back = start === c.start_time && end === c.end_time
    await mut.setSession(date, c.id, c.teacher_id, r, { meta: back ? rest : { ...rest, time: { start, end } } })
    toast.success(back ? `Lớp về giờ cố định ${c.start_time}` : `Đã đổi giờ ngày ${vdShort(date)}: ${start}–${end}`)
  }

  /** Đổi GV cho đúng một ngày (như ô GV cũ): "__off" = lớp nghỉ, "__none" = chưa có GV. */
  const saveDayTeacher = async (v: Values): Promise<string | void> => {
    if (!teacherFor) return
    const { c, date } = teacherFor
    const { r } = dayTeacherInfo(m, date, c)
    const val = String(v.teacher ?? "")
    if (val === "__off") {
      await mut.setSession(date, c.id, c.teacher_id, r, { teacher_id: c.teacher_id, teacher_status: "A" })
      toast.success(`Đã cho lớp nghỉ ngày ${vdShort(date)}`)
      return
    }
    const tid = val === "__none" ? null : val
    if (!r && (tid ?? null) === (c.teacher_id ?? null)) return
    await mut.setSession(date, c.id, c.teacher_id, r, { teacher_id: tid, teacher_status: r?.teacher_status === "A" ? "" : r?.teacher_status })
    toast.success((tid ?? null) === (c.teacher_id ?? null) ? "Lớp về GV theo lịch" : `Đã đổi GV ngày ${vdShort(date)}`)
  }
  const tf = teacherFor ? dayTeacherInfo(m, teacherFor.date, teacherFor.c) : null

  // Sửa lịch cố định / ghi chú luôn dùng dòng gốc (dòng trong danh sách có thể mang giờ đã đổi riêng ngày đó).
  const base = (c: ClassRow) => m.cls(c.id) ?? c
  const menu = (c: ClassRow, date: string) => (
    <ClassMenu c={c} date={date} onEdit={() => setEditing(base(c))} onTeacher={() => setTeacherFor({ c, date })} onNote={() => setNoteFor(base(c))} onTime={() => setTimeFor({ c, date })} />
  )
  /** Mở form thêm (c = null) hoặc sửa buổi học */
  const edit = (c: ClassRow | null, pre?: Values) => {
    setPrefill(pre)
    setEditing(c ? base(c) : c)
  }

  const dialogs = (
    <>
      <ClassFormDialog open={editing !== undefined} onOpenChange={(o) => !o && setEditing(undefined)} editing={editing ?? null} prefill={prefill} />
      <FormDialog
        open={!!teacherFor}
        onOpenChange={(o) => !o && setTeacherFor(null)}
        title={teacherFor ? `Đổi GV ngày ${vdShort(teacherFor.date)}` : "Đổi GV"}
        description={
          teacherFor
            ? `${DAYS[parseDate(teacherFor.date).getDay()]} ${teacherFor.c.start_time} · ${teacherFor.c.subject} · ${studentNames(m, teacherFor.c) || "chưa có HV"}. Chỉ áp dụng cho ngày này.`
            : undefined
        }
        fields={[
          {
            key: "teacher",
            label: "Giáo viên đứng lớp ngày này",
            type: "select",
            required: true,
            options: [
              { value: "__none", label: "Chưa có GV" },
              ...m.teachers
                .slice()
                .sort(byName)
                .map((t) => ({ value: t.id, label: `${t.name}${t.id === teacherFor?.c.teacher_id ? " (theo lịch)" : ""}` })),
              { value: "__off", label: "Nghỉ, không có GV" },
            ],
            hint: "Chọn GV khác = dạy thay (lương tính cho GV đó). Chọn Nghỉ = lớp không học, GV theo lịch không có lương buổi này.",
          },
        ]}
        initial={{ teacher: tf ? (tf.off ? "__off" : tf.cur || "__none") : "" }}
        onSubmit={saveDayTeacher}
        submitLabel="Lưu"
      />
      <FormDialog
        open={!!timeFor}
        onOpenChange={(o) => !o && setTimeFor(null)}
        title={timeFor ? `Đổi giờ ngày ${vdShort(timeFor.date)}` : "Đổi giờ"}
        description={
          timeFor
            ? `${timeFor.c.subject} · ${studentNames(m, timeFor.c) || "chưa có HV"}. Lịch cố định ${base(timeFor.c).start_time}–${base(timeFor.c).end_time}; chỉ đổi đúng ngày ${DAYS[parseDate(timeFor.date).getDay()].toLowerCase()} ${vdShort(timeFor.date)}, các tuần khác giữ nguyên.`
            : undefined
        }
        fields={[
          { key: "start_time", label: "Từ", type: "time", required: true, half: true },
          { key: "end_time", label: "Đến", type: "time", required: true, half: true },
          {
            key: "_back",
            label: "",
            hidden: () => !timeFor || !movedFrom(m, timeFor.c),
            render: ({ set }) => (
              <button
                type="button"
                className="self-start text-sm font-medium text-primary hover:underline"
                onClick={() => {
                  const o = base(timeFor!.c)
                  set("start_time", o.start_time)
                  set("end_time", o.end_time)
                }}
              >
                Trả về giờ cố định {base(timeFor!.c).start_time}–{base(timeFor!.c).end_time}
              </button>
            ),
          },
        ]}
        initial={{ start_time: timeFor?.c.start_time ?? "", end_time: timeFor?.c.end_time ?? "" }}
        onSubmit={saveDayTime}
        submitLabel="Lưu giờ ngày này"
      />
      <FormDialog
        open={!!noteFor}
        onOpenChange={(o) => !o && setNoteFor(null)}
        title="Ghi chú lớp"
        description={noteFor ? `${noteFor.is_makeup && noteFor.makeup_date ? `Bù ${vdShort(noteFor.makeup_date)}` : DAYS[noteFor.weekday]} ${noteFor.start_time} · ${noteFor.subject}` : undefined}
        fields={[{ key: "note", label: "Ghi chú", placeholder: "VD: Quỳnh bắt đầu học 2/12", hint: "Hiện ngay dưới tên học viên ở Lịch học và Điểm danh." }]}
        initial={{ note: noteFor?.note ?? "" }}
        onSubmit={async (v) => {
          if (!noteFor) return
          const note = String(v.note ?? "")
          if (note !== noteFor.note) await mut.patch("classes", noteFor.id, { note }, note ? "Đã lưu ghi chú" : "Đã xoá ghi chú")
        }}
        submitLabel="Lưu ghi chú"
      />
    </>
  )
  return { menu, edit, dialogs }
}

/** Cuộn tới dòng lớp đang hiện (bảng hoặc danh sách, cái nào đang hiển thị). */
export function scrollToClass(id: string, smooth = true) {
  const el = [...document.querySelectorAll<HTMLElement>(`[data-lop="${id}"]`)].find((e) => e.offsetParent)
  el?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" })
}
