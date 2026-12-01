/* Lịch học theo tuần (vCls của app cũ): mỗi thứ một card đóng / mở được (mở sẵn hôm nay), lớp xếp theo giờ,
   chỗ trống từng lớp. Mỗi dòng chỉ chữ + một nút ⋯: Đổi GV ngày đó (dạy thay / lớp nghỉ cho đúng NGÀY của tuần
   đang xem, lịch các tuần khác giữ nguyên), Ghi chú, Sửa, Xoá.
   Lớp trùng phòng (trừ "Tại nhà") hoặc trùng GV cùng giờ có nhãn cảnh báo ngay trên dòng và trên đầu ngày. */
import { Fragment, useMemo, useState, type MouseEvent } from "react"
import { useSearchParams } from "react-router"
import { AlertTriangle, CalendarPlus, CalendarX2, Check, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, ClipboardCheck, MoreHorizontal, Pencil, Plus, Repeat, Repeat2, StickyNote, Trash2, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { Badge, Card, CardHeader, DateNav, EmptyState, SearchInput, Subject, Td, Th, dayTitle } from "@/components/common"
import { ALL, ClearFilters, FilterBar, FilterSelect, useUrlFilters } from "@/components/filter-bar"
import { FormDialog, type Values } from "@/components/form-dialog"
import { ClassFormDialog } from "@/components/schedule/class-form"
import { MakeupBadge } from "@/components/schedule/shared"
import { ClassAttendance, classProgress } from "@/components/attendance/class-attendance"
import { useNow } from "@/components/overview/use-now"
import { AvatarStack, StudentLink, TrialTag } from "@/components/student-panel"
import { MAX_GROUP, SUBJECTS, TEACHER_STATUS_LABEL } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { capacity, effectiveTeacherStatus, freeSlots, isFull, onDay, regularClasses, sessionTeacherId, studentNames, subList, type Model } from "@/lib/domain"
import { DAYS, byName, matches, parseDate, shiftDate, timeToMin, today, vd, vdShort, weekRange, WEEK_ORDER } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

const dayOrder = (d: number) => (d + 6) % 7
const sortClasses = (a: ClassRow, b: ClassRow) => dayOrder(a.weekday) - dayOrder(b.weekday) || a.start_time.localeCompare(b.start_time)

/* ---------- Trùng phòng / trùng GV trong một ngày ---------- */
type Clash = { room: boolean; teacher: boolean }
const minOf = (t: string) => timeToMin(t) ?? 0
const overlaps = (a: ClassRow, b: ClassRow) => minOf(a.start_time) < minOf(b.end_time) && minOf(b.start_time) < minOf(a.end_time)
/** GV thật sự đứng lớp ngày đó; null nếu lớp nghỉ (GV nghỉ, không có GV). */
function dayTeacher(m: Model, date: string, c: ClassRow) {
  const r = m.session(date, c.id)
  const off = !!r && r.teacher_status === "A" && (r.teacher_id ?? null) === (c.teacher_id ?? null)
  return off ? null : sessionTeacherId(m, date, c)
}
const joins = (c: ClassRow) => (c.meta as { joins?: string } | null)?.joins
function dayClashes(m: Model, date: string, list: ClassRow[]) {
  const out = new Map<string, Clash>()
  let roomPairs = 0
  let teacherPairs = 0
  const get = (id: string) => out.get(id) ?? (out.set(id, { room: false, teacher: false }), out.get(id)!)
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]
      const b = list[j]
      if (!overlaps(a, b)) continue
      // Học bù "học chung" một lớp còn chỗ (meta.joins): cùng phòng, cùng GV là đúng, không phải trùng.
      if (joins(a) === b.id || joins(b) === a.id) continue
      if (a.room && a.room === b.room && a.room !== "Tại nhà") {
        get(a.id).room = get(b.id).room = true
        roomPairs++
      }
      const ta = dayTeacher(m, date, a)
      if (ta && ta === dayTeacher(m, date, b)) {
        get(a.id).teacher = get(b.id).teacher = true
        teacherPairs++
      }
    }
  }
  return { byClass: out, roomPairs, teacherPairs }
}
function ClashBadges({ clash }: { clash?: Clash }) {
  if (!clash || (!clash.room && !clash.teacher)) return null
  return (
    <>
      {clash.room ? (
        <Badge tone="warning">
          <AlertTriangle className="size-3" aria-hidden /> Trùng phòng
        </Badge>
      ) : null}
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
function dayTeacherInfo(m: Model, date: string, c: ClassRow) {
  const r = m.session(date, c.id)
  const off = !!r && r.teacher_status === "A" && (r.teacher_id ?? null) === (c.teacher_id ?? null)
  const cur = r?.teacher_id || c.teacher_id || ""
  const sub = !off && !!(cur && c.teacher_id && cur !== c.teacher_id)
  return { r, off, cur, sub }
}

function TeacherText({ c, date }: { c: ClassRow; date: string }) {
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
function SlotText({ c }: { c: ClassRow }) {
  if (c.is_makeup) return <span className="text-muted tabular-nums">{c.student_ids.length} HV</span>
  const n = c.student_ids.length
  const cap = capacity(c)
  const f = freeSlots(c)
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className="text-muted">
        {n}/{cap}
      </span>
      {f > 0 ? <span className="font-medium text-[var(--success)]"> · còn {f} chỗ</span> : <span className="text-muted"> · {c.is_full && cap - n > 0 ? "full" : "đầy"}</span>}
    </span>
  )
}

/** Nút điểm danh của dòng lớp: cho biết đã điểm danh chưa, bấm để mở / đóng khung điểm danh ngay dưới dòng. */
function AttendanceToggle({ c, date, open, onToggle, className }: { c: ClassRow; date: string; open: boolean; onToggle: () => void; className?: string }) {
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
const rowClick = (toggle: () => void) => (e: MouseEvent) => {
  if ((e.target as HTMLElement).closest("button,a,input,select,textarea,[role=menuitem],[role=dialog],[role=listbox]")) return
  if (window.getSelection()?.toString()) return
  toggle()
}

/** Một nút ⋯ cho mỗi buổi: đổi GV đúng ngày đó, ghi chú, sửa, xoá. */
function ClassMenu({ c, date, onEdit, onTeacher, onNote }: { c: ClassRow; date: string; onEdit: () => void; onTeacher: () => void; onNote: () => void }) {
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
function StudentLinks({ c, sep = " - " }: { c: ClassRow; sep?: string }) {
  const m = useM()
  const ids = c.student_ids.filter((id) => m.student(id))
  if (!ids.length) return <span className="font-normal text-muted">Chưa có học viên</span>
  return (
    <>
      {ids.map((id, i) => (
        <Fragment key={id}>
          {i ? sep : null}
          <StudentLink id={id} className="inline" />
          <TrialTag id={id} />
        </Fragment>
      ))}
    </>
  )
}

function NoteText({ c }: { c: ClassRow }) {
  if (!c.note) return null
  return (
    <p className="flex items-start gap-1.5 text-xs text-pretty text-foreground/75">
      <StickyNote className="mt-px size-3.5 shrink-0 text-muted" aria-hidden />
      {c.note}
    </p>
  )
}

/* ---------- Một thứ trong tuần (đóng / mở) ---------- */
type RowHandlers = { onEdit: (c: ClassRow) => void; onTeacher: (c: ClassRow, date: string) => void; onNote: (c: ClassRow) => void }

/** Khung điểm danh mở ngay dưới dòng lớp (dùng chung phần điểm danh với trang Điểm danh). */
function AttendancePanel({ c, date, onClose }: { c: ClassRow; date: string; onClose: () => void }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <ClassAttendance c={c} date={date} onCollapse={onClose} />
    </div>
  )
}

function DayCard({ weekday, date, list, clashes, open, onToggle, handlers }: {
  weekday: number
  date: string
  list: ClassRow[]
  clashes: Map<string, Clash>
  open: boolean
  onToggle: () => void
  handlers: RowHandlers
}) {
  const m = useM()
  const free = list.reduce((a, c) => a + freeSlots(c), 0)
  const isToday = date === today()
  const clashCount = list.filter((c) => clashes.get(c.id)?.room || clashes.get(c.id)?.teacher).length
  /* Lớp đang mở khung điểm danh (mở nhiều lớp cùng lúc được). */
  const [att, setAtt] = useState<Set<string>>(() => new Set())
  const toggleAtt = (id: string) =>
    setAtt((x) => {
      const n = new Set(x)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const doneCount = date <= today() ? list.filter((c) => classProgress(m, date, c).complete).length : 0
  const menu = (c: ClassRow) => <ClassMenu c={c} date={date} onEdit={() => handlers.onEdit(c)} onTeacher={() => handlers.onTeacher(c, date)} onNote={() => handlers.onNote(c)} />
  const badges = (c: ClassRow) =>
    c.is_makeup || clashes.get(c.id)?.room || clashes.get(c.id)?.teacher ? (
      <span className="mt-1 flex flex-wrap items-start gap-1">
        <MakeupBadge c={c} />
        <ClashBadges clash={clashes.get(c.id)} />
      </span>
    ) : null
  return (
    <Card className="@container overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn("flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-item-hover sm:px-5", open && "border-b border-border")}
      >
        <ChevronRight className={cn("size-4 shrink-0 text-muted transition-transform duration-200", open && "rotate-90")} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className={cn("block text-base font-semibold sm:inline", isToday && "text-primary")}>{DAYS[weekday]}</span>
          <span className="text-sm whitespace-nowrap text-muted tabular-nums sm:ml-2">
            {vdShort(date)}
            {isToday ? " · hôm nay" : ""} · {list.length} buổi
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
          {clashCount ? (
            <Badge tone="warning">
              <AlertTriangle className="size-3" aria-hidden /> {clashCount} trùng
            </Badge>
          ) : null}
          {date <= today() ? (
            doneCount === list.length ? (
              <Badge tone="success">
                <Check className="size-3" aria-hidden /> Đã điểm danh
              </Badge>
            ) : (
              <span className="text-xs whitespace-nowrap text-muted tabular-nums">
                Điểm danh {doneCount}/{list.length}
              </span>
            )
          ) : free ? (
            <Badge tone="success">còn {free} chỗ</Badge>
          ) : (
            <span className="text-xs text-muted">hết chỗ</span>
          )}
        </span>
      </button>

      {open ? (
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
                  <Th className="w-36">Điểm danh</Th>
                  <Th className="w-12">
                    <span className="sr-only">Thao tác</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {list.map((c, i) => {
                  const isOpen = att.has(c.id)
                  return (
                    <Fragment key={c.id}>
                      <tr onClick={rowClick(() => toggleAtt(c.id))} className={cn("cursor-pointer transition-colors hover:bg-item-hover [&>td]:align-top", isOpen && "bg-item-hover [&>td]:border-b-0")}>
                        <Td className="pt-3 text-center text-xs text-muted tabular-nums">{String(i + 1).padStart(2, "0")}</Td>
                        <Td className="min-w-0">
                          <p className="text-sm font-medium text-pretty">
                            <StudentLinks c={c} />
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
                            {c.level ? `${c.level} · ` : ""}
                            <SlotText c={c} />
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
                        <Td className="py-2">
                          <AttendanceToggle c={c} date={date} open={isOpen} onToggle={() => toggleAtt(c.id)} />
                        </Td>
                        <Td align="right" className="py-2">
                          {menu(c)}
                        </Td>
                      </tr>
                      {isOpen ? (
                        <tr>
                          <td colSpan={8} className="border-b border-border bg-item-hover px-4 pt-0 pb-4 sm:px-5">
                            <div className="ml-6 max-w-3xl">
                              <AttendancePanel c={c} date={date} onClose={() => toggleAtt(c.id)} />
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
              const isOpen = att.has(c.id)
              return (
                <li key={c.id} className={cn(isOpen && "bg-item-hover")}>
                  <div onClick={rowClick(() => toggleAtt(c.id))} className="flex cursor-pointer gap-3 px-4 py-3 transition-colors hover:bg-item-hover sm:px-5">
                    <span className="w-11 shrink-0 text-sm font-semibold tabular-nums">
                      {c.start_time}
                      <span className="block text-xs font-normal text-muted">{c.end_time}</span>
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex min-w-0 items-start gap-2">
                        <AvatarStack ids={c.student_ids} size={22} max={3} />
                        <p className="min-w-0 flex-1 text-sm font-medium text-pretty">
                          <StudentLinks c={c} />
                        </p>
                        <span className="-mt-1.5 -mr-2 shrink-0">{menu(c)}</span>
                      </div>
                      {badges(c)}
                      <span className="text-xs text-pretty text-muted">
                        <Subject name={c.subject} className="text-foreground/85" />
                        {[c.level, c.room ? `Phòng ${c.room}` : ""].filter(Boolean).map((x) => `\u00a0· ${x}`).join("")}
                        {"\u00a0· "}
                        <SlotText c={c} />
                      </span>
                      <NoteText c={c} />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <TeacherText c={c} date={date} />
                        <AttendanceToggle c={c} date={date} open={isOpen} onToggle={() => toggleAtt(c.id)} />
                      </div>
                    </div>
                  </div>
                  {isOpen ? (
                    <div className="px-3 pb-3 sm:px-4">
                      <AttendancePanel c={c} date={date} onClose={() => toggleAtt(c.id)} />
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </>
      ) : null}
    </Card>
  )
}

/* ---------- GV dạy thay / GV nghỉ (vSubs) ---------- */
function SubsCard({ onAdd }: { onAdd: () => void }) {
  const m = useM()
  const mut = useMutations()
  const list = subList(m, shiftDate(today(), -30)).reverse()
  const cancel = (date: string, c: ClassRow) => {
    const r = m.session(date, c.id)
    void mut
      .setSession(date, c.id, c.teacher_id, r, { teacher_id: c.teacher_id, teacher_status: r?.teacher_status === "A" ? "" : r?.teacher_status })
      .then(() => toast.success("Đã huỷ, lớp về GV theo lịch"))
  }
  return (
    <Card className="overflow-hidden">
      <CardHeader icon={Repeat}
        className="pb-3"
        title="GV dạy thay / GV nghỉ"
        description="30 ngày gần đây và sắp tới. Lương tính cho GV thực tế đứng lớp theo đơn giá của GV đó; GV nghỉ không có lương buổi đó."
        actions={
          <Button onClick={onAdd}>
            <Repeat2 /> Xếp GV dạy thay
          </Button>
        }
      />
      {list.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {list.map(({ date, c, s, sub, off }) => (
            <li key={`${date}|${c.id}`} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {dayTitle(date)} <span className="font-normal text-muted tabular-nums">· {c.start_time}</span>
                </p>
                <p className="truncate text-xs text-muted">
                  {c.subject} · <StudentLinks c={c} sep=", " />
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="text-muted">
                  Theo lịch: <span className="text-foreground">{m.teacher(c.teacher_id)?.name ?? "—"}</span>
                </span>
                {off && !sub ? (
                  <span className="font-medium text-[var(--error-strong)]">Nghỉ, không có GV</span>
                ) : (
                  <span className="font-medium text-[var(--warning)]">Đứng lớp: {m.teacher(s.teacher_id)?.name ?? "—"}</span>
                )}
                <span className="text-xs text-muted">{TEACHER_STATUS_LABEL[effectiveTeacherStatus(m, date, c.id)]}</span>
                <Button size="sm" variant="ghost" onClick={() => cancel(date, c)}>
                  <Undo2 /> Huỷ
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-border px-4 py-4 text-sm text-muted sm:px-5">Chưa có buổi dạy thay hay GV nghỉ nào trong 30 ngày qua và sắp tới.</p>
      )}
    </Card>
  )
}

/* ---------- Trang ---------- */

export default function SchedulePage() {
  const m = useM()
  const mut = useMutations()
  const [params, setParams] = useSearchParams()
  const week = params.get("tuan") ?? today()
  const setWeek = (d: string) => setParams((p) => (p.set("tuan", d), p), { replace: true })
  /* Bộ lọc lưu trên URL (?gv= &thu= &mon= &q= &con=1) để chép link mở ra đúng cách xem. */
  const f = useUrlFilters(["q", "gv", "thu", "mon", "con"] as const)
  const day = f.get("thu") || ALL
  const subject = f.get("mon") || ALL
  const teacher = f.get("gv") || ALL
  const q = f.get("q")
  const onlyFree = f.get("con") === "1"
  const [editing, setEditing] = useState<ClassRow | null | undefined>(undefined)
  const [subOpen, setSubOpen] = useState(false)
  const [teacherFor, setTeacherFor] = useState<{ c: ClassRow; date: string } | null>(null)
  const [noteFor, setNoteFor] = useState<ClassRow | null>(null)

  const [w1, w2] = weekRange(week)
  const totalFree = m.classes.reduce((a, c) => a + freeSlots(c), 0)
  const regularCount = regularClasses(m).length
  const usedSubjects = SUBJECTS.filter((s) => m.classes.some((c) => c.subject === s))
  const days = useMemo(
    () =>
      WEEK_ORDER.filter((d) => day === ALL || String(d) === day).map((d) => ({
        weekday: d,
        date: shiftDate(w1, dayOrder(d)),
        list: m.classes
          .filter((c) => {
            const date = shiftDate(w1, dayOrder(d))
            if (!onDay(c, date)) return false
            if (subject !== ALL && c.subject !== subject) return false
            if (onlyFree && (c.is_makeup || isFull(c))) return false
            // GV theo lịch hoặc GV thật sự đứng lớp ngày đó (dạy thay cũng tính).
            if (teacher !== ALL && c.teacher_id !== teacher && dayTeacher(m, date, c) !== teacher) return false
            return matches(q, studentNames(m, c), c.subject, c.room, c.level, c.note)
          })
          .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject)),
      }))
        .filter((x) => x.list.length)
        .map((x) => {
          // Trùng phòng / GV tính trên mọi lớp của ngày (không theo bộ lọc), rồi gắn nhãn cho lớp đang hiện.
          const all = m.classes.filter((c) => onDay(c, x.date))
          return { ...x, ...dayClashes(m, x.date, all) }
        }),
    [m, w1, day, subject, onlyFree, teacher, q],
  )
  /* Đếm trên các lớp đang hiện, để bộ lọc không báo trùng của lớp đã bị ẩn. */
  const roomClashed = days.reduce((a, d) => a + d.list.filter((c) => d.byClass.get(c.id)?.room).length, 0)
  const teacherClashed = days.reduce((a, d) => a + d.list.filter((c) => d.byClass.get(c.id)?.teacher).length, 0)
  const filtered = f.active
  const shownFree = days.reduce((a, d) => a + d.list.reduce((x, c) => x + freeSlots(c), 0), 0)

  /* Mở sẵn "hôm nay" (không có thì ngày tới gần nhất, rồi ngày đầu); đang lọc thì mở mọi ngày khớp.
     Bấm tay để mở / thu gọn từng ngày, nhớ theo tuần + bộ lọc đang xem. */
  const viewKey = `${w1}|${params.toString()}`
  const [manual, setManual] = useState<{ key: string; map: Record<number, boolean> }>({ key: viewKey, map: {} })
  const ov = manual.key === viewKey ? manual.map : {}
  const now = today()
  const focus = days.find((d) => d.date === now) ?? days.find((d) => d.date > now) ?? days[0]
  const isOpen = (d: { weekday: number }) => (d.weekday in ov ? ov[d.weekday] : filtered || d.weekday === focus?.weekday)
  const allOpen = days.length > 0 && days.every(isOpen)
  const setAll = (v: boolean) => setManual({ key: viewKey, map: Object.fromEntries(days.map((d) => [d.weekday, v])) })
  const toggle = (wd: number) => setManual({ key: viewKey, map: { ...ov, [wd]: !isOpen({ weekday: wd }) } })

  const saveSub = async (v: Values): Promise<string | void> => {
    const c = m.cls(String(v.class_id))
    const date = String(v.date ?? "")
    if (!c) return "Chọn lớp"
    if (!date) return "Chọn ngày"
    const wd = parseDate(date).getDay()
    if (c.is_makeup && c.makeup_date && date !== c.makeup_date) return `Đây là lịch học bù ngày ${vd(c.makeup_date)}, chọn đúng ngày đó`
    if (!onDay(c, date)) return `Ngày ${vd(date)} là ${DAYS[wd]}, lớp này học ${DAYS[c.weekday]}`
    const r = m.session(date, c.id)
    const tid = String(v.teacher_id ?? "")
    if (tid) await mut.setSession(date, c.id, c.teacher_id, r, { teacher_id: tid, teacher_status: r?.teacher_status === "A" ? "" : (r?.teacher_status ?? "") })
    else await mut.setSession(date, c.id, c.teacher_id, r, { teacher_id: c.teacher_id, teacher_status: "A" })
    toast.success(tid ? "Đã xếp GV dạy thay" : "Đã cho lớp nghỉ ngày này")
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <DateNav value={week} onChange={setWeek} step={7} todayLabel="Tuần này" label={`Tuần ${vdShort(w1)} – ${vdShort(w2)}`} />
        <Button variant="default" className="sm:ml-auto" onClick={() => setEditing(null)}>
          <Plus /> Thêm buổi học
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <FilterBar>
          <SearchInput value={q} onChange={(v) => f.set("q", v)} placeholder="Tìm học viên, phòng…" className="sm:w-56 sm:shrink-0" />
          <FilterSelect
            label="Lọc theo giáo viên"
            allLabel="Tất cả giáo viên"
            value={teacher === ALL ? "" : teacher}
            onChange={(v) => f.set("gv", v)}
            className="sm:w-48"
            options={m.teachers
              .slice()
              .sort(byName)
              .map((t) => ({ value: t.id, label: t.name }))}
          />
          <FilterSelect
            label="Lọc theo thứ"
            allLabel="Tất cả các thứ"
            value={day === ALL ? "" : day}
            onChange={(v) => f.set("thu", v)}
            options={WEEK_ORDER.map((d) => ({ value: String(d), label: DAYS[d] }))}
          />
          <FilterSelect
            label="Lọc theo môn"
            allLabel="Tất cả môn"
            value={subject === ALL ? "" : subject}
            onChange={(v) => f.set("mon", v)}
            options={SUBJECTS.map((s) => ({ value: s, label: s }))}
          />
          <label className="col-span-2 flex h-10 cursor-pointer items-center gap-2 text-sm whitespace-nowrap sm:px-1">
            <Switch checked={onlyFree} onCheckedChange={(v) => f.set("con", v)} />
            Chỉ lớp còn chỗ
          </label>
          <ClearFilters show={filtered} onClear={f.clear} />
        </FilterBar>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-sm text-muted">
            {filtered ? (
              <>
                Đang lọc: <span className="font-medium text-foreground tabular-nums">{days.reduce((a, d) => a + d.list.length, 0)}</span> buổi khớp ·{" "}
                {shownFree ? <Badge tone="success">còn {shownFree} chỗ</Badge> : <span className="font-medium text-foreground">không còn chỗ</span>} trong các lớp này
              </>
            ) : (
              <>
                Lịch cố định <span className="font-medium text-foreground tabular-nums">{regularCount}</span> buổi/tuần · Tổng chỗ trống:{" "}
                <span className="font-medium text-foreground tabular-nums">{totalFree}</span> (nhóm tối đa {MAX_GROUP})
              </>
            )}
          </p>
          {days.length > 1 ? (
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setAll(!allOpen)}>
              {allOpen ? <ChevronsDownUp /> : <ChevronsUpDown />}
              {allOpen ? "Thu gọn" : "Mở tất cả"}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="hidden flex-wrap gap-x-3 gap-y-1 text-sm text-muted sm:flex">
        {usedSubjects.map((s) => (
          <Subject key={s} name={s} />
        ))}
      </div>

      {roomClashed + teacherClashed ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-4 py-2.5 text-sm text-[var(--warning)]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="text-pretty">
            {[roomClashed ? `${roomClashed} lớp trùng phòng` : "", teacherClashed ? `${teacherClashed} lớp trùng giáo viên` : ""].filter(Boolean).join(" và ")} với lớp khác cùng giờ trong tuần này. Ngày có lớp trùng có nhãn cam; mở ngày đó và bấm ⋯ để sửa.
          </p>
        </div>
      ) : null}

      {days.length ? (
        days.map((d) => (
          <DayCard
            key={d.date}
            weekday={d.weekday}
            date={d.date}
            list={d.list}
            clashes={d.byClass}
            open={isOpen(d)}
            onToggle={() => toggle(d.weekday)}
            handlers={{ onEdit: (c) => setEditing(c), onTeacher: (c, date) => setTeacherFor({ c, date }), onNote: (c) => setNoteFor(c) }}
          />
        ))
      ) : (
        <Card>
          {m.classes.length ? (
            <EmptyState
              icon={CalendarX2}
              title="Không có buổi nào khớp bộ lọc"
              description="Thử bỏ bớt điều kiện lọc, hoặc xem tuần khác."
              action={filtered ? <Button onClick={f.clear}>Xoá lọc</Button> : null}
            />
          ) : (
            <EmptyState
              icon={CalendarPlus}
              title="Chưa có buổi học nào"
              description="Thêm buổi học cố định theo thứ, gán học viên và giáo viên."
              action={
                <Button variant="default" onClick={() => setEditing(null)}>
                  <Plus /> Thêm buổi học
                </Button>
              }
            />
          )}
        </Card>
      )}

      <p className="text-sm text-pretty text-muted">
        Dạy thay hoặc cho lớp nghỉ một ngày: bấm ⋯ ở dòng lớp, chọn Đổi GV. Chỉ áp dụng cho đúng ngày đó của tuần đang xem; lịch cố định các tuần khác không đổi.
      </p>

      <SubsCard onAdd={() => setSubOpen(true)} />

      <ClassFormDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        editing={editing ?? null}
        prefill={{ weekday: day === ALL ? "1" : day }}
      />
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
      <FormDialog
        open={subOpen}
        onOpenChange={setSubOpen}
        title="Xếp GV dạy thay / GV nghỉ"
        description="Chọn lớp và đúng ngày lớp học. Để trống GV dạy thay nghĩa là lớp nghỉ ngày đó."
        fields={[
          {
            key: "class_id",
            label: "Lớp",
            type: "search",
            required: true,
            options: m.classes
              .slice()
              .sort(sortClasses)
              .map((c) => ({
                value: c.id,
                label: `${c.is_makeup && c.makeup_date ? `Bù ${vdShort(c.makeup_date)}` : DAYS[c.weekday]} ${c.start_time} · ${c.subject} · ${studentNames(m, c) || "(chưa có HV)"}`,
                hint: m.teacher(c.teacher_id)?.name,
              })),
          },
          { key: "date", label: "Ngày nghỉ / dạy thay", type: "date", required: true, hint: "Phải đúng thứ của lớp." },
          { key: "teacher_id", label: "GV dạy thay", type: "select", allowEmpty: "— Không có GV (lớp nghỉ) —", options: m.teachers.slice().sort(byName).map((t) => ({ value: t.id, label: t.name })) },
        ]}
        initial={{ class_id: "", date: today(), teacher_id: "" }}
        onSubmit={saveSub}
        submitLabel="Lưu thay đổi"
      />
    </div>
  )
}
