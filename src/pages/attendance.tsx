/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Điểm danh theo ngày — việc chính hằng ngày. Dòng lớp và khung điểm danh dùng chung với Lịch học (components/schedule/class-rows):
   bấm dòng lớp là mở khung ngay bên dưới. Lớp đã tới giờ mà chưa điểm danh xong thì mở sẵn. */
import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router"
import { CalendarX2, CheckCheck, Clock, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Badge, Card, DateNav, EmptyState, SearchInput, dayTitle } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, NoMatch, ResultCount, countBy, useUrlFilters } from "@/components/filter-bar"
import { useNow } from "@/components/overview/use-now"
import { Segmented } from "@/components/schedule/shared"
import { GOLD_BADGE } from "@/components/attendance/class-attendance"
import { ClassRows, dayClashes, scrollToClass, useClassActions } from "@/components/schedule/class-rows"
import { MonthMatrix } from "@/components/attendance/month-matrix"
import { FormDialog } from "@/components/form-dialog"
import { useMutations } from "@/lib/data"
import { classProgress } from "@/components/attendance/class-attendance"
import { classLevel, classesOn, live, rate, sessionTeacherId } from "@/lib/domain"
import { DAYS_SHORT, byName, hoursFmt, matches, money, parseDate, timeToMin, today, vdShort, vnCompare } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { sessionNames } from "@/lib/trials"
import type { ClassRow } from "@/lib/types"

type Timing = "live" | "soon" | null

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
          const names = sessionNames(m, date, c)
          if (!matches(q, ...names, c.subject, c.room, classLevel(m, c), c.note, m.teacher(teacherOf(c))?.name)) return false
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
  const isDone = (c: ClassRow) => classProgress(m, date, c).complete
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

  /* Mở sẵn khung điểm danh của lớp đã tới giờ mà chưa điểm danh xong; bấm tay để mở / thu gọn từng lớp. */
  const started = (c: ClassRow) => date < now.date || (isToday && (timeToMin(c.start_time) ?? 0) <= now.minutes)
  const openIds = new Set(shown.filter((c) => (c.id in ov ? ov[c.id] : started(c) && !doneIds.has(c.id))).map((c) => c.id))
  const clashes = useMemo(() => dayClashes(m, date, classesOn(m, date)).byClass, [m, date])
  const actions = useClassActions()

  // Mở trang hôm nay: cuộn tới lớp đang học, không có thì lớp sắp tới gần nhất (một lần mỗi ngày đang xem).
  // Link từ Tổng quan (?lop=<id>): mở sẵn và cuộn tới đúng lớp đó.
  const scrolledFor = useRef<string | null>(null)
  const lop = params.get("lop")
  useEffect(() => {
    if (!lop || !list.some((c) => c.id === lop)) return
    scrolledFor.current = date
    if (!(lop in ov)) setOv(lop, true)
    setParams((p) => (p.delete("lop"), p), { replace: true })
    requestAnimationFrame(() => scrollToClass(lop, false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lop, list])
  useEffect(() => {
    if (lop || !isToday || showAll || scrolledFor.current === date || !list.length) return
    scrolledFor.current = date
    const target = list.find((c) => (timeToMin(c.end_time) ?? 0) > now.minutes)
    if (!target || target.id === list[0].id) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    requestAnimationFrame(() => scrollToClass(target.id, !reduce))
  }, [lop, isToday, showAll, date, list, now.minutes])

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
        <Card className="@container overflow-hidden">
          <ClassRows
            date={date}
            list={shown}
            open={openIds}
            onToggle={(id) => setOv(id, !openIds.has(id))}
            onTouch={(id) => {
              if (!(id in ov)) setOv(id, true)
            }}
            menu={(c) => actions.menu(c, date)}
            clashes={clashes}
            extra={(c) => {
              const t = timingOf(c)
              return t === "live" ? <Badge className={GOLD_BADGE}>Đang học</Badge> : t === "soon" ? <Badge>Sắp học</Badge> : null
            }}
          />
        </Card>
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
      {actions.dialogs}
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
