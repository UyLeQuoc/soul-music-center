/* Lịch học theo tuần (vCls của app cũ): lịch cố định theo thứ, chỗ trống từng lớp,
   đổi GV ở cột GV = dạy thay / lớp nghỉ cho đúng NGÀY của tuần đang xem, lịch các tuần khác giữ nguyên. */
import { Fragment, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { CalendarPlus, CalendarX2, Plus, Repeat2, StickyNote, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Card, CardHeader, DateNav, EmptyState, Subject, Td, Th, dayTitle } from "@/components/common"
import { FormDialog, type Option, type Values } from "@/components/form-dialog"
import { RowActions, Segmented } from "@/components/schedule/shared"
import { WeekGrid } from "@/components/schedule/week-grid"
import { StudentLink } from "@/components/student-panel"
import { MAX_GROUP, ROOMS, SUBJECTS, TEACHER_STATUS_LABEL, subjectDot } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { capacity, classType, effectiveTeacherStatus, freeSlots, isFull, studentNames, subList, type Model } from "@/lib/domain"
import { DAYS, byName, parseDate, shiftDate, today, vd, vdShort, weekRange, WEEK_ORDER } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

const ALL = "__all"
const dayOrder = (d: number) => (d + 6) % 7
const sortClasses = (a: ClassRow, b: ClassRow) => dayOrder(a.weekday) - dayOrder(b.weekday) || a.start_time.localeCompare(b.start_time)

/* ---------- Ô GV theo ngày (gvCell / setDayT) ---------- */
function DayTeacherSelect({ c, date, className }: { c: ClassRow; date: string; className?: string }) {
  const m = useM()
  const mut = useMutations()
  const r = m.session(date, c.id)
  const off = !!r && r.teacher_status === "A" && (r.teacher_id ?? null) === (c.teacher_id ?? null)
  const cur = off ? "__off" : r?.teacher_id || c.teacher_id || ""
  const sub = off || !!(cur && c.teacher_id && cur !== c.teacher_id)
  const change = (v: string) => {
    if (v === "__off") return void mut.setSession(date, c.id, c.teacher_id, r, { teacher_id: c.teacher_id, teacher_status: "A" })
    const tid = v === "__none" ? null : v
    if (!r && (tid ?? null) === (c.teacher_id ?? null)) return
    void mut.setSession(date, c.id, c.teacher_id, r, { teacher_id: tid, teacher_status: r?.teacher_status === "A" ? "" : r?.teacher_status })
  }
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <Select value={cur || "__none"} onValueChange={change}>
        <SelectTrigger
          size="sm"
          className={cn("w-full min-w-36", sub && "border-[var(--warning)] bg-[var(--warning-bg)] font-medium text-[var(--warning)]")}
          aria-label={`GV ngày ${vd(date)}`}
        >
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
      {sub ? (
        <span className="truncate text-xs text-[var(--warning)]">{off ? "GV nghỉ ngày này" : `thay ${m.teacher(c.teacher_id)?.name ?? ""}`}</span>
      ) : null}
    </div>
  )
}

function SlotText({ c }: { c: ClassRow }) {
  const n = c.student_ids.length
  const cap = capacity(c)
  const f = freeSlots(c)
  return (
    <span className={cn("shrink-0 text-sm whitespace-nowrap tabular-nums", f > 0 ? "text-[var(--success)]" : "text-[var(--error-strong)]")}>
      {n}/{cap}
      {f > 0 ? ` · còn ${f}` : c.is_full && cap - n > 0 ? " · full" : " · đầy"}
    </span>
  )
}

/** Ghi chú lớp: có ghi chú thì hiện chữ, không có thì chỉ một nút nhỏ; bấm để sửa trong ô nổi. */
function NoteCell({ c }: { c: ClassRow }) {
  const mut = useMutations()
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {c.note ? (
          <button type="button" className="block w-full cursor-pointer truncate rounded-md text-left text-xs text-foreground/80 hover:text-foreground hover:underline" title={c.note}>
            {c.note}
          </button>
        ) : (
          <Button variant="ghost" size="icon-sm" aria-label="Thêm ghi chú" title="Thêm ghi chú">
            <StickyNote />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3">
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const v = String(new FormData(e.currentTarget).get("note") ?? "").normalize("NFC").replace(/\s+/g, " ").trim()
            if (v !== c.note) void mut.patch("classes", c.id, { note: v }, "Đã lưu ghi chú")
            setOpen(false)
          }}
        >
          <label htmlFor={`note-${c.id}`} className="text-sm font-medium">
            Ghi chú lớp
          </label>
          <Input id={`note-${c.id}`} name="note" defaultValue={c.note} placeholder="VD: Quỳnh bắt đầu học 2/12" autoFocus />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button type="submit" size="sm" variant="default">
              Lưu ghi chú
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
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
        </Fragment>
      ))}
    </>
  )
}

/* ---------- Một thứ trong tuần ---------- */
function DayCard({ weekday, date, list, onEdit }: { weekday: number; date: string; list: ClassRow[]; onEdit: (c: ClassRow) => void }) {
  const mut = useMutations()
  const free = list.reduce((a, c) => a + freeSlots(c), 0)
  /* Một dòng chữ liền: dấu "·" dính chữ trước (nbsp), không rơi xuống đầu dòng. */
  const line2 = (c: ClassRow, mobile: boolean) => {
    const parts = [c.subject, mobile ? "" : c.level, mobile ? c.room : ""].filter(Boolean)
    return (
      <span className="block text-xs text-pretty text-muted">
        <span className={cn("mr-1.5 inline-block size-2 rounded-full align-middle", subjectDot(c.subject))} aria-hidden />
        <span className="text-foreground/80">{parts[0]}</span>
        {parts.slice(1).map((x) => `\u00a0· ${x}`).join("")}
      </span>
    )
  }
  return (
    <Card className="@container overflow-hidden">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-border px-4 py-3 sm:px-5">
        <h2 className="text-base font-semibold">{DAYS[weekday]}</h2>
        <span className="text-sm text-muted tabular-nums">
          {vdShort(date)} · {list.length} buổi{free ? ` · còn ${free} chỗ` : ""}
        </span>
      </div>

      {/* Desktop, tablet: bảng */}
      <div className="hidden sm:block">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr>
              <Th className="w-28">Giờ</Th>
              <Th>Học viên</Th>
              <Th className="w-28">Slot</Th>
              <Th className="hidden w-20 @3xl:table-cell">Phòng</Th>
              <Th className="w-52">GV (đổi để dạy thay)</Th>
              <Th className="hidden w-40 @3xl:table-cell">Ghi chú</Th>
              <Th className="w-12">
                <span className="sr-only">Thao tác</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} className="[&:last-child>td]:border-b-0">
                <Td className="whitespace-nowrap tabular-nums">
                  {c.start_time}–{c.end_time}
                </Td>
                <Td className="min-w-0">
                  <p className="text-sm text-pretty">
                    <StudentLinks c={c} />
                  </p>
                  <div className="mt-0.5">
                    {line2(c, false)}
                    {c.room ? <span className="text-xs text-muted @3xl:hidden">Phòng {c.room}</span> : null}
                  </div>
                </Td>
                <Td>
                  <SlotText c={c} />
                  <label className="mt-1 flex w-fit cursor-pointer items-center gap-1.5 text-xs text-muted" title="Full slot — không nhận thêm học viên">
                    <Checkbox checked={c.is_full} onCheckedChange={(v) => void mut.patch("classes", c.id, { is_full: !!v })} aria-label="Full slot, không nhận thêm học viên" />
                    Full
                  </label>
                </Td>
                <Td className="hidden whitespace-nowrap @3xl:table-cell">{c.room || <span className="text-muted">—</span>}</Td>
                <Td>
                  <DayTeacherSelect c={c} date={date} />
                </Td>
                <Td className="hidden min-w-0 @3xl:table-cell">
                  <NoteCell c={c} />
                </Td>
                <Td align="right">
                  <RowActions label={`${c.subject} ${c.start_time}`} onEdit={() => onEdit(c)} onDelete={() => void mut.trash("classes", c.id, "buổi học")} />
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Điện thoại: danh sách dòng */}
      <ul className="divide-y divide-border sm:hidden">
        {list.map((c) => (
          <li key={c.id} className="flex gap-3 px-4 py-3">
            <span className="w-11 shrink-0 text-sm font-semibold tabular-nums">
              {c.start_time}
              <span className="block text-xs font-normal text-muted">{c.end_time}</span>
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <p className="text-sm text-pretty">
                <StudentLinks c={c} />
              </p>
              {c.note ? <p className="text-xs text-pretty text-muted">{c.note}</p> : null}
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">{line2(c, true)}</div>
                <SlotText c={c} />
              </div>
              <DayTeacherSelect c={c} date={date} />
            </div>
            <RowActions label={`${c.subject} ${c.start_time}`} onEdit={() => onEdit(c)} onDelete={() => void mut.trash("classes", c.id, "buổi học")} />
          </li>
        ))}
      </ul>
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
      <CardHeader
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

/* ---------- Form buổi học (editCls) ---------- */
/** Học viên chọn được cho lớp: đang học (bảo lưu / nghỉ thì ẩn), nhưng vẫn giữ người đã có trong lớp đang sửa. */
const studentOptions = (m: Model, current?: ClassRow): Option[] =>
  m.students
    .filter((s) => !s.status || current?.student_ids.includes(s.id))
    .sort(byName)
    .map((s) => ({ value: s.id, label: s.name, hint: s.code || undefined }))

function classFields(m: Model, current?: ClassRow) {
  const rooms = ROOMS.map((r) => ({ value: r, label: r }))
  if (current?.room && !ROOMS.includes(current.room)) rooms.push({ value: current.room, label: current.room })
  const sOpts = studentOptions(m, current)
  return [
    { key: "subject", label: "Môn học", type: "select" as const, required: true, options: SUBJECTS.map((s) => ({ value: s, label: s })), hint: "Môn có \"1/1\" là lớp 1 kèm 1 (1 học viên)." },
    ...[0, 1, 2, 3].map((i) => ({ key: `s${i}`, label: `Học viên ${i + 1}`, type: "search" as const, half: true, options: sOpts, allowEmpty: "— Trống —", placeholder: "— Trống —" })),
    { key: "teacher_id", label: "Giáo viên", type: "select" as const, allowEmpty: "— Chọn —", options: m.teachers.slice().sort(byName).map((t) => ({ value: t.id, label: t.name })) },
    { key: "weekday", label: "Thứ", type: "select" as const, required: true, options: WEEK_ORDER.map((d) => ({ value: String(d), label: DAYS[d] })) },
    { key: "start_time", label: "Từ", type: "time" as const, required: true, half: true },
    { key: "end_time", label: "Đến", type: "time" as const, required: true, half: true },
    { key: "room", label: "Phòng", type: "select" as const, half: true, options: rooms },
    { key: "level", label: "Trình độ", half: true, placeholder: "VD: NC1 - Basics" },
    { key: "is_full", label: "Slot", type: "select" as const, options: [{ value: "0", label: "Còn nhận học viên" }, { value: "1", label: "Full slot — không nhận thêm" }] },
    { key: "note", label: "Ghi chú" },
  ]
}

/* ---------- Trang ---------- */
const LG = "(min-width: 1024px)"
function useIsLg() {
  const [v, setV] = useState(() => typeof window !== "undefined" && window.matchMedia(LG).matches)
  useEffect(() => {
    const mq = window.matchMedia(LG)
    const f = () => setV(mq.matches)
    mq.addEventListener("change", f)
    return () => mq.removeEventListener("change", f)
  }, [])
  return v
}
type View = "luoi" | "ds"

export default function SchedulePage() {
  const m = useM()
  const mut = useMutations()
  const [params, setParams] = useSearchParams()
  const week = params.get("tuan") ?? today()
  const setWeek = (d: string) => setParams((p) => (p.set("tuan", d), p), { replace: true })
  const isLg = useIsLg()
  const xem = params.get("xem")
  const view: View = xem === "luoi" || xem === "ds" ? xem : isLg ? "luoi" : "ds"
  const setView = (v: View) => setParams((p) => (p.set("xem", v), p), { replace: true })
  const [day, setDay] = useState(ALL)
  const [subject, setSubject] = useState(ALL)
  const [onlyFree, setOnlyFree] = useState(false)
  const [editing, setEditing] = useState<ClassRow | null | undefined>(undefined)
  const [subOpen, setSubOpen] = useState(false)

  const [w1, w2] = weekRange(week)
  const totalFree = m.classes.reduce((a, c) => a + freeSlots(c), 0)
  const usedSubjects = SUBJECTS.filter((s) => m.classes.some((c) => c.subject === s))
  const days = useMemo(
    () =>
      WEEK_ORDER.filter((d) => day === ALL || String(d) === day).map((d) => ({
        weekday: d,
        date: shiftDate(w1, dayOrder(d)),
        list: m.classes
          .filter((c) => c.weekday === d && (subject === ALL || c.subject === subject) && (!onlyFree || !isFull(c)))
          .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject)),
      })).filter((x) => x.list.length),
    [m.classes, w1, day, subject, onlyFree],
  )
  const filtered = day !== ALL || subject !== ALL || onlyFree
  /* Lưới tuần giữ đủ cột các thứ (kể cả thứ không có lớp khớp lọc), trừ khi lọc một thứ. */
  const gridDays = useMemo(
    () =>
      WEEK_ORDER.filter((d) => day === ALL || String(d) === day).map((d) => ({
        weekday: d,
        date: shiftDate(w1, dayOrder(d)),
        list: m.classes.filter((c) => c.weekday === d && (subject === ALL || c.subject === subject) && (!onlyFree || !isFull(c))),
      })),
    [m.classes, w1, day, subject, onlyFree],
  )

  const initial = (c: ClassRow | null): Values =>
    c
      ? {
          subject: c.subject,
          ...Object.fromEntries([0, 1, 2, 3].map((i) => [`s${i}`, c.student_ids[i] ?? ""])),
          teacher_id: c.teacher_id ?? "",
          weekday: String(c.weekday),
          start_time: c.start_time,
          end_time: c.end_time,
          room: c.room,
          level: c.level,
          is_full: c.is_full ? "1" : "0",
          note: c.note,
        }
      : { subject: "Piano nhóm", s0: "", s1: "", s2: "", s3: "", teacher_id: "", weekday: day === ALL ? "1" : day, start_time: "17:00", end_time: "18:00", room: "Trong", level: "", is_full: "0", note: "" }

  const saveClass = async (v: Values): Promise<string | void> => {
    const sids = [...new Set([0, 1, 2, 3].map((i) => String(v[`s${i}`] ?? "")).filter(Boolean))]
    const subjectV = String(v.subject)
    if (classType({ subject: subjectV }) === "1" && sids.length > 1) return "Lớp 1 kèm 1 chỉ có 1 học viên"
    if (classType({ subject: subjectV }) !== "1" && sids.length > MAX_GROUP) return `Lớp nhóm tối đa ${MAX_GROUP} học viên (đang chọn ${sids.length})`
    if (String(v.end_time) <= String(v.start_time)) return "Giờ kết thúc phải sau giờ bắt đầu"
    const row = {
      ...((editing ?? {}) as Record<string, unknown>),
      subject: subjectV,
      student_ids: sids,
      teacher_id: String(v.teacher_id ?? "") || null,
      weekday: Number(v.weekday),
      start_time: String(v.start_time),
      end_time: String(v.end_time),
      room: String(v.room ?? ""),
      level: String(v.level ?? ""),
      note: String(v.note ?? ""),
      is_full: v.is_full === "1",
      meta: editing?.meta ?? {},
    }
    await mut.save("classes", row, editing ? "Đã lưu buổi học" : "Đã thêm buổi học")
  }

  const saveSub = async (v: Values): Promise<string | void> => {
    const c = m.cls(String(v.class_id))
    const date = String(v.date ?? "")
    if (!c) return "Chọn lớp"
    if (!date) return "Chọn ngày"
    const wd = parseDate(date).getDay()
    if (wd !== c.weekday) return `Ngày ${vd(date)} là ${DAYS[wd]}, lớp này học ${DAYS[c.weekday]}`
    const r = m.session(date, c.id)
    const tid = String(v.teacher_id ?? "")
    if (tid) await mut.setSession(date, c.id, c.teacher_id, r, { teacher_id: tid, teacher_status: r?.teacher_status === "A" ? "" : (r?.teacher_status ?? "") })
    else await mut.setSession(date, c.id, c.teacher_id, r, { teacher_id: c.teacher_id, teacher_status: "A" })
    toast.success(tid ? "Đã xếp GV dạy thay" : "Đã cho lớp nghỉ ngày này")
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <DateNav value={week} onChange={setWeek} step={7} todayLabel="Tuần này" label={`Tuần ${vdShort(w1)} – ${vdShort(w2)}`} />
        <Segmented<View>
          value={view}
          onChange={setView}
          label="Chế độ xem lịch"
          options={[
            { value: "luoi", label: "Lưới tuần" },
            { value: "ds", label: "Danh sách" },
          ]}
        />
        <Button variant="default" className="sm:ml-auto" onClick={() => setEditing(null)}>
          <Plus /> Thêm buổi học
        </Button>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Select value={day} onValueChange={setDay}>
            <SelectTrigger className="w-full sm:w-40" aria-label="Lọc theo thứ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tất cả các thứ</SelectItem>
              {WEEK_ORDER.map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {DAYS[d]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={subject} onValueChange={setSubject}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Lọc theo môn">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tất cả môn</SelectItem>
              {SUBJECTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="col-span-2 flex h-10 cursor-pointer items-center gap-2 text-sm sm:col-span-1 sm:px-1">
            <Switch checked={onlyFree} onCheckedChange={setOnlyFree} />
            Chỉ lớp còn chỗ
          </label>
        </div>
        <p className="text-sm text-muted lg:ml-auto">
          Tổng chỗ trống: <span className="font-medium text-foreground tabular-nums">{totalFree}</span> (nhóm tối đa {MAX_GROUP})
        </p>
      </div>

      <div className="hidden flex-wrap gap-x-3 gap-y-1 text-sm text-muted sm:flex">
        {usedSubjects.map((s) => (
          <Subject key={s} name={s} />
        ))}
      </div>

      {days.length && view === "luoi" ? (
        <WeekGrid days={gridDays} onEdit={(c) => setEditing(c)} />
      ) : days.length ? (
        days.map((d) => <DayCard key={d.weekday} {...d} onEdit={(c) => setEditing(c)} />)
      ) : (
        <Card>
          {m.classes.length ? (
            <EmptyState
              icon={CalendarX2}
              title="Không có buổi học nào khớp bộ lọc"
              description="Thử bỏ bớt điều kiện lọc."
              action={
                filtered ? (
                  <Button
                    onClick={() => {
                      setDay(ALL)
                      setSubject(ALL)
                      setOnlyFree(false)
                    }}
                  >
                    Xoá lọc
                  </Button>
                ) : null
              }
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
        {view === "luoi"
          ? "Bấm một lớp để sửa. Muốn xếp GV dạy thay hay cho lớp nghỉ một ngày: dùng nút Xếp GV dạy thay bên dưới, hoặc đổi ở cột GV trong chế độ Danh sách."
          : "Đổi GV ở cột GV để xếp dạy thay hoặc cho lớp nghỉ: chỉ áp dụng cho đúng ngày của tuần đang xem (ô cam là có thay đổi). Lịch cố định các tuần khác không đổi."}
      </p>

      <SubsCard onAdd={() => setSubOpen(true)} />

      <FormDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        title={editing ? "Sửa buổi học" : "Thêm buổi học"}
        fields={classFields(m, editing ?? undefined)}
        initial={initial(editing ?? null)}
        onSubmit={saveClass}
        submitLabel={editing ? "Lưu buổi học" : "Thêm buổi học"}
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
              .map((c) => ({ value: c.id, label: `${DAYS[c.weekday]} ${c.start_time} · ${c.subject} · ${studentNames(m, c) || "(chưa có HV)"}`, hint: m.teacher(c.teacher_id)?.name })),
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
