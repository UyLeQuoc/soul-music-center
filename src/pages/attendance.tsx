/* Điểm danh theo ngày — việc chính hằng ngày. Phần điểm danh của từng lớp ở components/attendance/class-attendance
   (Lịch học dùng chung: bấm dòng lớp là mở ngay bên dưới). Lớp đã điểm danh xong thu gọn thành một dòng tóm tắt. */
import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router"
import { CalendarX2, Check, CheckCheck, Clock, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Badge, Card, DateNav, EmptyState, SearchInput, Subject, dayTitle } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, NoMatch, ResultCount, countBy, useUrlFilters } from "@/components/filter-bar"
import { useNow } from "@/components/overview/use-now"
import { MakeupBadge, Segmented } from "@/components/schedule/shared"
import { StudentLink, TrialTag } from "@/components/student-panel"
import { joinsOf } from "@/components/attendance/makeup-action"
import { ClassAttendance, GOLD_BADGE, MARK_TONE, classStudents } from "@/components/attendance/class-attendance"
import { MonthMatrix } from "@/components/attendance/month-matrix"
import { FormDialog } from "@/components/form-dialog"
import { MARK_LABEL } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { classesOn, effectiveTeacherStatus, live, rate, sessionTeacherId } from "@/lib/domain"
import { DAYS_SHORT, byName, hoursFmt, matches, money, parseDate, timeToMin, today, vdShort, vnCompare } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

type Timing = "live" | "soon" | null

function ClassCard({ c, date, timing, collapsed, onOpen, onTouch, onCollapse }: {
  c: ClassRow
  date: string
  timing: Timing
  collapsed: boolean
  onOpen: () => void
  onTouch: () => void
  onCollapse: () => void
}) {
  const m = useM()
  const s = m.session(date, c.id)
  const marks = m.marks(date, c.id)
  const tid = sessionTeacherId(m, date, c)
  const teacher = m.teacher(tid)
  const off = s?.teacher_status === "A" && (s.teacher_id ?? c.teacher_id) === c.teacher_id
  const sub = !!(c.teacher_id && tid && tid !== c.teacher_id)
  const students = classStudents(m, c)
  const timingBadge = timing === "live" ? <Badge className={GOLD_BADGE}>Đang học</Badge> : timing === "soon" ? <Badge>Sắp học</Badge> : null

  if (collapsed)
    return (
      <Card id={`lop-${c.id}`} className="scroll-mt-36">
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="mt-0.5 w-11 shrink-0 text-sm font-semibold text-muted tabular-nums">{c.start_time}</span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <Subject name={c.subject} className="font-medium" />
                <MakeupBadge c={c} />
                <Badge tone="success">
                  <Check className="size-3" aria-hidden />
                  <span className="hidden sm:inline">Đã điểm danh</span>
                  <span className="sr-only sm:hidden">Đã điểm danh</span>
                </Badge>
                {timingBadge}
              </p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {students.map((x) => {
                  const st = marks.get(x.id)
                  return (
                    <span key={x.id} className="inline-flex min-w-0 items-center gap-1.5 text-xs">
                      <StudentLink id={x.id} name={x.name} avatar={22} className="min-h-6 font-normal" />
                      <TrialTag id={x.id} />
                      {st ? <Badge tone={MARK_TONE[st]} className={st === "B" ? GOLD_BADGE : undefined}>{MARK_LABEL[st]}</Badge> : null}
                    </span>
                  )
                })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pl-14 sm:pl-0">
            <span className="min-w-0 truncate text-xs text-muted">
              {off ? "GV nghỉ" : teacher?.name ?? (joinsOf(c) ? "Học chung lớp" : "Chưa có GV")}
              {sub ? " (dạy thay)" : ""}
            </span>
            <Button size="sm" onClick={onOpen} className="ml-auto sm:ml-0">
              Mở lại
            </Button>
          </div>
        </div>
      </Card>
    )

  return (
    <Card id={`lop-${c.id}`} className={cn("scroll-mt-36 overflow-hidden", timing === "live" && "border-gold/70")}>
      <div className="flex items-start gap-3 border-b border-border px-4 py-3 sm:px-5">
        <span className="mt-0.5 shrink-0 text-sm font-semibold tabular-nums">
          {c.start_time}
          <span className="block text-xs font-normal text-muted">{c.end_time}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <Subject name={c.subject} className="font-semibold" />
            <MakeupBadge c={c} />
            {timingBadge}
          </p>
          <p className="mt-0.5 text-xs text-pretty text-muted">{[c.room ? `Phòng ${c.room}` : "", c.level, c.note].filter(Boolean).join(" · ") || `${students.length} học viên`}</p>
        </div>
      </div>
      <ClassAttendance c={c} date={date} onTouch={onTouch} onCollapse={onCollapse} />
    </Card>
  )
}

function ExtraShifts({ date }: { date: string }) {
  const m = useM()
  const mut = useMutations()
  const [open, setOpen] = useState(false)
  const list = live(m.db.extraShifts).filter((x) => x.shift_date === date)
  return (
    <Card>
      <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gold/20 text-[#6b4e0f]">
          <Clock className="size-[18px]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">Ca làm khác trong ngày</h2>
          <p className="text-sm text-muted">Giờ dạy ngoài lịch cố định, tính vào lương GV.</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus /> Thêm ca
        </Button>
      </div>
      {list.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {list.map((x) => {
            const t = m.teacher(x.teacher_id)
            return (
              <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t?.name ?? "—"}</p>
                  <p className="truncate text-xs text-muted">
                    {x.kind === "1" ? "1 kèm 1" : "Nhóm"} · {hoursFmt(x.hours)} giờ · {money(x.hours * rate(t, x.kind))}
                    {x.note ? ` · ${x.note}` : ""}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label="Xoá ca" onClick={() => void mut.trash("extra_shifts", x.id, "ca làm")}>
                  <Trash2 />
                </Button>
              </li>
            )
          })}
        </ul>
      ) : null}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Thêm ca làm khác"
        initial={{ teacher_id: "", kind: "g", hours: 1, note: "" }}
        fields={[
          { key: "teacher_id", label: "Giáo viên", type: "select", required: true, options: m.teachers.map((t) => ({ value: t.id, label: t.name })) },
          { key: "kind", label: "Loại", type: "select", half: true, options: [{ value: "1", label: "1 kèm 1" }, { value: "g", label: "Nhóm" }] },
          { key: "hours", label: "Số giờ", type: "number", half: true, required: true },
          { key: "note", label: "Ghi chú" },
        ]}
        onSubmit={async (v) => {
          await mut.save("extra_shifts", { shift_date: date, teacher_id: String(v.teacher_id), kind: v.kind as "1" | "g", hours: Number(v.hours) || 0, note: String(v.note ?? ""), meta: {} }, "Đã thêm ca làm")
        }}
      />
    </Card>
  )
}

function DailyAttendance() {
  const m = useM()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const date = params.get("ngay") ?? today()
  const setDate = (d: string) => setParams((p) => (p.set("ngay", d), p), { replace: true })
  const [showAll, setShowAll] = useState(false)
  const [filter, setFilter] = useState<"all" | "todo">("all")
  /** Mở / thu gọn tay theo từng lớp, chỉ trong ngày đang xem. true = mở, false = thu gọn. */
  const [override, setOverride] = useState<{ date: string; map: Record<string, boolean> }>({ date, map: {} })
  const ov = override.date === date ? override.map : {}
  const setOv = (id: string, v: boolean) => setOverride({ date, map: { ...ov, [id]: v } })
  const isToday = date === now.date
  const baseList = useMemo(
    () =>
      showAll
        ? m.classes.slice().sort((a, b) => a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject))
        : classesOn(m, date),
    [m, showAll, date],
  )
  /* Bộ lọc trên URL: ?q= (học viên, lớp) &gv= (GV đứng lớp ngày đó, kể cả dạy thay) &mon= &phong= */
  const f = useUrlFilters(["q", "gv", "mon", "phong"] as const)
  const q = f.get("q")
  const gv = f.get("gv")
  const mon = f.get("mon")
  const phong = f.get("phong")
  const teacherOf = (c: ClassRow) => sessionTeacherId(m, date, c)
  const list = useMemo(
    () =>
      baseList.filter((c) => {
        if (gv && teacherOf(c) !== gv && c.teacher_id !== gv) return false
        if (mon && c.subject !== mon) return false
        if (phong && c.room !== phong) return false
        if (q) {
          const names = c.student_ids.map((id) => m.student(id)?.name ?? "")
          if (!matches(q, ...names, c.subject, c.room, c.level, c.note, m.teacher(teacherOf(c))?.name)) return false
        }
        return true
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseList, q, gv, mon, phong, m, date],
  )
  const teacherCounts = countBy(baseList, (c) => teacherOf(c))
  const subjectCounts = countBy(baseList, (c) => c.subject)
  const roomCounts = countBy(baseList, (c) => c.room)
  /** Xong = mọi học viên đã có điểm danh (lớp không học viên: đã điểm danh GV). */
  const isDone = (c: ClassRow) => {
    const ids = c.student_ids.filter((id) => m.student(id) && !m.student(id)!.deleted_at)
    const mk = m.marks(date, c.id)
    return ids.length ? ids.every((id) => mk.has(id)) : !!effectiveTeacherStatus(m, date, c.id)
  }
  const doneIds = new Set(list.filter(isDone).map((c) => c.id))
  const todoCount = list.length - doneIds.size
  const shown = filter === "todo" ? list.filter((c) => !doneIds.has(c.id)) : list
  const timingOf = (c: ClassRow): Timing => {
    if (!isToday) return null
    const st = timeToMin(c.start_time) ?? 0
    const en = timeToMin(c.end_time) ?? 0
    if (now.minutes >= st && now.minutes < en) return "live"
    if (st > now.minutes && st - now.minutes <= 60) return "soon"
    return null
  }

  // Mở trang hôm nay: cuộn tới lớp đang học, không có thì lớp sắp tới gần nhất (một lần mỗi ngày đang xem).
  const scrolledFor = useRef<string | null>(null)
  useEffect(() => {
    if (!isToday || showAll || scrolledFor.current === date || !list.length) return
    scrolledFor.current = date
    const target = list.find((c) => (timeToMin(c.end_time) ?? 0) > now.minutes)
    if (!target || target.id === list[0].id) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    requestAnimationFrame(() => document.getElementById(`lop-${target.id}`)?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }))
  }, [isToday, showAll, date, list, now.minutes])

  const filterControl = (
    <Segmented
      label="Lọc lớp"
      value={filter}
      onChange={setFilter}
      options={[
        { value: "all", label: <>Tất cả <span className="tabular-nums">{list.length}</span></> },
        { value: "todo", label: <>Chưa điểm danh <span className="tabular-nums">{todoCount}</span></> },
      ]}
    />
  )
  const showAllControl = (
    <label className="flex cursor-pointer items-center gap-2 text-sm whitespace-nowrap">
      <Switch checked={showAll} onCheckedChange={setShowAll} />
      Hiện tất cả lớp
    </label>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-16 z-10 -mx-4 -my-2 flex items-center gap-3 bg-background px-4 py-2 sm:-mx-6 sm:px-6">
        <DateNav
          value={date}
          onChange={setDate}
          label={
            <>
              <span className="sm:hidden">{`${DAYS_SHORT[parseDate(date).getDay()]} ${vdShort(date)}`}</span>
              <span className="hidden sm:inline">{dayTitle(date)}</span>
            </>
          }
        />
        <div className="ml-auto hidden items-center gap-4 lg:flex">
          {filterControl}
          {showAllControl}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 lg:hidden">
        {filterControl}
        {showAllControl}
      </div>
      {baseList.length ? (
        <FilterBar>
          <SearchInput value={q} onChange={(v) => f.set("q", v)} placeholder="Tìm học viên, lớp…" className="col-span-2 sm:w-56 sm:shrink-0" />
          <FilterSelect
            label="Lọc theo giáo viên"
            allLabel="Tất cả giáo viên"
            value={gv}
            onChange={(v) => f.set("gv", v)}
            className="col-span-2 sm:col-auto sm:w-48"
            options={m.teachers
              .filter((t) => teacherCounts.has(t.id) || t.id === gv)
              .sort(byName)
              .map((t) => ({ value: t.id, label: t.name, count: teacherCounts.get(t.id) ?? 0 }))}
          />
          <FilterSelect
            label="Lọc theo môn"
            allLabel="Tất cả môn"
            value={mon}
            onChange={(v) => f.set("mon", v)}
            options={[...subjectCounts.keys()].filter(Boolean).sort(vnCompare).map((s) => ({ value: s, label: s, count: subjectCounts.get(s) }))}
          />
          <FilterSelect
            label="Lọc theo phòng"
            allLabel="Tất cả phòng"
            value={phong}
            onChange={(v) => f.set("phong", v)}
            className="sm:w-36"
            options={[...roomCounts.keys()].filter(Boolean).sort(vnCompare).map((r) => ({ value: r, label: r, count: roomCounts.get(r) }))}
          />
          <ClearFilters show={f.active} onClear={f.clear} />
        </FilterBar>
      ) : null}
      <ResultCount
        show={f.active}
        count={list.length}
        unit="buổi"
        idle={
          list.length ? (
            <>
              <span className="font-medium text-foreground tabular-nums">{list.length}</span> buổi {showAll ? "(tất cả lớp, để điểm danh bù)" : "theo lịch"} · đã điểm danh xong{" "}
              <span className="font-medium text-foreground tabular-nums">{doneIds.size}</span>
            </>
          ) : null
        }
      />

      {shown.length ? (
        shown.map((c) => (
          <ClassCard
            key={c.id}
            c={c}
            date={date}
            timing={timingOf(c)}
            collapsed={c.id in ov ? !ov[c.id] : doneIds.has(c.id)}
            onOpen={() => setOv(c.id, true)}
            onTouch={() => {
              if (!(c.id in ov)) setOv(c.id, true)
            }}
            onCollapse={() => setOv(c.id, false)}
          />
        ))
      ) : list.length ? (
        <Card>
          <EmptyState icon={CheckCheck} title="Các lớp trong ngày đã điểm danh xong" action={<Button onClick={() => setFilter("all")}>Xem tất cả lớp</Button>} />
        </Card>
      ) : f.active && baseList.length ? (
        <Card>
          <NoMatch what="buổi nào" onClear={f.clear} />
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={CalendarX2}
            title="Ngày này không có buổi nào theo lịch"
            description="Cần điểm danh học bù cho lớp ngày khác thì bật Hiện tất cả lớp."
            action={<Button onClick={() => setShowAll(true)}>Hiện tất cả lớp</Button>}
          />
        </Card>
      )}

      <ExtraShifts date={date} />
    </div>
  )
}

/** Điểm danh: theo ngày (mặc định) hoặc bảng điểm danh tháng (?xem=thang), như hai nút của bản v5. */
export default function AttendancePage() {
  const [params, setParams] = useSearchParams()
  const view = params.get("xem") === "thang" ? "thang" : "ngay"
  const setView = (v: "ngay" | "thang") =>
    setParams(
      (p) => {
        if (v === "thang") p.set("xem", "thang")
        else p.delete("xem")
        return p
      },
      { replace: true },
    )
  return (
    <div className="flex flex-col gap-4">
      <Segmented<"ngay" | "thang">
        label="Chế độ xem điểm danh"
        value={view}
        onChange={setView}
        options={[
          { value: "ngay", label: "Theo ngày" },
          { value: "thang", label: "Bảng tháng" },
        ]}
      />
      {view === "thang" ? <MonthMatrix /> : <DailyAttendance />}
    </div>
  )
}
