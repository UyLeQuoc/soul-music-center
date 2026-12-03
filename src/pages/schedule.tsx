/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Lịch học theo tuần (vCls của app cũ): mỗi thứ một card đóng / mở được (mở sẵn hôm nay), lớp xếp theo giờ,
   chỗ trống từng lớp. Mỗi dòng chỉ chữ + một nút ⋯: Đổi GV ngày đó (dạy thay / lớp nghỉ cho đúng NGÀY của tuần
   đang xem, lịch các tuần khác giữ nguyên), Ghi chú, Sửa, Xoá.
   Lớp trùng GV cùng giờ có nhãn cảnh báo ngay trên dòng và trên đầu ngày (không báo trùng phòng: một phòng dạy được nhiều lớp). */
import { useMemo, useState, type ReactNode } from "react"
import { useSearchParams } from "react-router"
import { AlertTriangle, CalendarPlus, CalendarX2, Check, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Plus, Repeat, Repeat2, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Badge, Card, CardHeader, DateNav, EmptyState, SearchInput, Subject, dayTitle } from "@/components/common"
import { ALL, ClearFilters, FilterBar, FilterSelect, useUrlFilters } from "@/components/filter-bar"
import { FormDialog, type Values } from "@/components/form-dialog"
import { ClassRows, StudentLinks, dayClashes, dayTeacher, useClassActions, type Clash } from "@/components/schedule/class-rows"
import { classProgress } from "@/components/attendance/class-attendance"
import { RoomView } from "@/components/schedule/room-view"
import { Segmented } from "@/components/schedule/shared"
import { MAX_GROUP, ROOMS, SUBJECTS, TEACHER_STATUS_LABEL } from "@/lib/constants"
import { useAuth } from "@/lib/auth"
import { useMutations } from "@/lib/data"
import { classLevel, onDate, effectiveTeacherStatus, freeSlots, isGuestRow, onDay, regularClasses, studentNames, subList } from "@/lib/domain"
import { DAYS, DAYS_SHORT, byName, matches, parseDate, shiftDate, today, vd, vdShort, weekRange, WEEK_ORDER } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { seatsOn, sessionNames } from "@/lib/trials"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

const dayOrder = (d: number) => (d + 6) % 7
const sortClasses = (a: ClassRow, b: ClassRow) => dayOrder(a.weekday) - dayOrder(b.weekday) || a.start_time.localeCompare(b.start_time)

/* ---------- Lọc nhiều thứ: T2-4-6, T3-5-7 hoặc tự chọn ---------- */
const DAY_PRESETS: { label: string; days: number[] }[] = [
  { label: "T2 · T4 · T6", days: [1, 3, 5] },
  { label: "T3 · T5 · T7", days: [2, 4, 6] },
  { label: "Cuối tuần", days: [6, 0] },
]
function DaysFilter({ value, onChange }: { value: Set<number>; onChange: (v: Set<number>) => void }) {
  const on = value.size > 0
  const label = !on ? "Tất cả các thứ" : WEEK_ORDER.filter((d) => value.has(d)).map((d) => DAYS_SHORT[d]).join(", ")
  const toggle = (d: number) => {
    const n = new Set(value)
    if (n.has(d)) n.delete(d)
    else n.add(d)
    onChange(n)
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Lọc theo thứ"
          className={cn(
            "flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-border-strong bg-surface px-3 text-sm sm:w-40",
            on && "border-primary/40 text-primary",
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-72 flex-col gap-3 p-3">
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">Chọn nhanh</p>
          <div className="flex flex-wrap gap-1.5">
            {DAY_PRESETS.map((p) => {
              const active = p.days.length === value.size && p.days.every((d) => value.has(d))
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange(new Set(p.days))}
                  className={cn(
                    "h-8 cursor-pointer rounded-lg border px-2.5 text-sm transition-colors",
                    active ? "border-primary/40 bg-primary-light font-medium text-primary" : "border-border-strong hover:bg-button-hover",
                  )}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">Hoặc chọn từng thứ</p>
          <div className="grid grid-cols-7 gap-1">
            {WEEK_ORDER.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={value.has(d)}
                aria-label={DAYS[d]}
                onClick={() => toggle(d)}
                className={cn(
                  "h-9 cursor-pointer rounded-lg border text-sm transition-colors",
                  value.has(d) ? "border-primary bg-primary font-medium text-primary-foreground" : "border-border-strong hover:bg-button-hover",
                )}
              >
                {DAYS_SHORT[d]}
              </button>
            ))}
          </div>
        </div>
        {on ? (
          <Button size="sm" variant="ghost" className="self-start" onClick={() => onChange(new Set())}>
            Bỏ lọc thứ
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

/* ---------- Một thứ trong tuần (đóng / mở) ---------- */
function DayCard({ weekday, date, list, clashes, open, onToggle, menu, readOnly }: {
  weekday: number
  date: string
  list: ClassRow[]
  clashes: Map<string, Clash>
  open: boolean
  onToggle: () => void
  menu?: (c: ClassRow, date: string) => ReactNode
  readOnly?: boolean
}) {
  const m = useM()
  const free = list.reduce((a, c) => a + seatsOn(m, date, c).free, 0)
  const isToday = date === today()
  const clashCount = list.filter((c) => clashes.get(c.id)?.teacher).length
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
          {!readOnly ? (
            date <= today() ? (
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
            )
          ) : null}
        </span>
      </button>

      {open ? (
        <ClassRows
          date={date}
          list={list}
          open={att}
          onToggle={toggleAtt}
          menu={menu ? (c) => menu(c, date) : undefined}
          clashes={clashes}
          readOnly={readOnly}
        />
      ) : null}
    </Card>
  )
}

/* ---------- GV dạy thay / GV nghỉ (vSubs) ---------- */
function SubsCard({ onAdd, readOnly, teacherId }: { onAdd?: () => void; readOnly?: boolean; teacherId?: string }) {
  const m = useM()
  const mut = useMutations()
  const raw = subList(m, shiftDate(today(), -30)).reverse()
  const list = readOnly
    ? teacherId
      ? raw.filter(({ c, s }) => c.teacher_id === teacherId || s.teacher_id === teacherId)
      : []
    : raw
  if (readOnly && !list.length) return null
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
        description={readOnly ? "30 ngày gần đây và sắp tới." : "30 ngày gần đây và sắp tới. Lương tính cho GV thực tế đứng lớp theo đơn giá của GV đó; GV nghỉ không có lương buổi đó."}
        actions={
          !readOnly && onAdd ? (
            <Button onClick={onAdd}>
              <Repeat2 /> Xếp GV dạy thay
            </Button>
          ) : null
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
                {!readOnly ? (
                  <Button size="sm" variant="ghost" onClick={() => cancel(date, c)}>
                    <Undo2 /> Huỷ
                  </Button>
                ) : null}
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
  const { isTeacher, profile } = useAuth()
  const readOnly = isTeacher
  const myTeacherId = isTeacher ? (profile?.teacher_id ?? "") : ""
  const [params, setParams] = useSearchParams()
  const week = params.get("tuan") ?? today()
  const setWeek = (d: string) => setParams((p) => (p.set("tuan", d), p), { replace: true })
  /* Bộ lọc lưu trên URL (?gv= &thu= &mon= &phong= &q= &con=1) để chép link mở ra đúng cách xem. */
  const f = useUrlFilters(["q", "gv", "thu", "mon", "phong", "con"] as const)
  const room = f.get("phong") || ALL
  /* Cách xem: theo ngày (mặc định) hoặc theo phòng (?xem=phong) */
  const view: "ngay" | "phong" = params.get("xem") === "phong" ? "phong" : "ngay"
  const setView = (v: "ngay" | "phong") =>
    setParams(
      (p) => {
        if (v === "phong") p.set("xem", "phong")
        else p.delete("xem")
        return p
      },
      { replace: true },
    )
  /* Lọc nhiều thứ một lúc: ?thu=1,3,5 (T2-4-6). */
  const dayKeys = f.get("thu").split(",").filter((x) => /^[0-6]$/.test(x))
  const daySet = new Set(dayKeys.map(Number))
  const firstDay = WEEK_ORDER.find((d) => daySet.has(d))
  const dayKey = dayKeys.join(",")
  const subject = f.get("mon") || ALL
  const teacher = readOnly ? ALL : f.get("gv") || ALL
  const q = f.get("q")
  const onlyFree = readOnly ? false : f.get("con") === "1"
  const actions = useClassActions()
  const [subOpen, setSubOpen] = useState(false)

  const [w1, w2] = weekRange(week)
  // Với giáo viên: chỉ tính trên các lớp của chính mình (cố định / học bù / có buổi dạy thay).
  const isMineOn = (c: ClassRow, date: string) =>
    !isTeacher || (!!myTeacherId && (c.teacher_id === myTeacherId || m.session(date, c.id)?.teacher_id === myTeacherId))
  const baseClasses = isTeacher
    ? m.classes.filter((c) => !!myTeacherId && (c.teacher_id === myTeacherId || m.db.sessions.some((s) => s.class_id === c.id && s.teacher_id === myTeacherId)))
    : m.classes
  const totalFree = m.classes.reduce((a, c) => a + freeSlots(c), 0)
  const regularCount = isTeacher
    ? regularClasses(m).filter((c) => !!myTeacherId && c.teacher_id === myTeacherId).length
    : regularClasses(m).length
  const usedSubjects = SUBJECTS.filter((s) => baseClasses.some((c) => c.subject === s))
  const usedRooms = isTeacher
    ? [...new Set(baseClasses.map((c) => c.room).filter(Boolean))]
    : [...new Set([...ROOMS, ...m.classes.map((c) => c.room).filter(Boolean)])]
  const days = useMemo(
    () =>
      WEEK_ORDER.filter((d) => !daySet.size || daySet.has(d)).map((d) => ({
        weekday: d,
        date: shiftDate(w1, dayOrder(d)),
        list: m.classes
          .filter((c) => {
            const date = shiftDate(w1, dayOrder(d))
            if (!onDay(c, date) || isGuestRow(m, c)) return false
            if (!isMineOn(c, date)) return false
            if (subject !== ALL && c.subject !== subject) return false
            if (room !== ALL && c.room !== room) return false
            if (onlyFree && (c.is_makeup || !seatsOn(m, date, c).free)) return false
            // GV theo lịch hoặc GV thật sự đứng lớp ngày đó (dạy thay cũng tính).
            if (teacher !== ALL && c.teacher_id !== teacher && dayTeacher(m, date, c) !== teacher) return false
            return matches(q, ...sessionNames(m, date, c), c.subject, c.room, classLevel(m, c), c.note)
          })
          .map((c) => onDate(m, shiftDate(w1, dayOrder(d)), c))
          .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject)),
      }))
        .filter((x) => x.list.length)
        .map((x) => {
          // Trùng GV tính trên mọi lớp của ngày (với GV: chỉ trên các lớp của chính mình), rồi gắn nhãn cho lớp đang hiện.
          const all = m.classes.filter((c) => onDay(c, x.date) && isMineOn(c, x.date)).map((c) => onDate(m, x.date, c))
          return { ...x, ...dayClashes(m, x.date, all) }
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m, w1, dayKey, subject, room, onlyFree, teacher, q, isTeacher, myTeacherId],
  )
  /* Đếm trên các lớp đang hiện, để bộ lọc không báo trùng của lớp đã bị ẩn. */
  const teacherClashed = days.reduce((a, d) => a + d.list.filter((c) => d.byClass.get(c.id)?.teacher).length, 0)
  const weekCount = days.reduce((a, d) => a + d.list.length, 0)
  const filtered = isTeacher ? !!(q || daySet.size || subject !== ALL || room !== ALL) : f.active
  const shownFree = days.reduce((a, d) => a + d.list.reduce((x, c) => x + seatsOn(m, d.date, c).free, 0), 0)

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


  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <DateNav value={week} onChange={setWeek} step={7} todayLabel="Tuần này" label={`Tuần ${vdShort(w1)} – ${vdShort(w2)}`} />
        <Segmented<"ngay" | "phong">
          label="Cách xem lịch"
          value={view}
          onChange={setView}
          options={[
            { value: "ngay", label: "Theo ngày" },
            { value: "phong", label: "Theo phòng" },
          ]}
        />
        {!readOnly ? (
          <Button variant="default" className="sm:ml-auto" onClick={() => actions.edit(null, { weekday: String(firstDay ?? 1) })}>
            <Plus /> Thêm buổi học
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <FilterBar>
          <SearchInput value={q} onChange={(v) => f.set("q", v)} placeholder="Tìm học viên, phòng…" className="sm:w-56 sm:shrink-0" />
          {!readOnly ? (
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
          ) : null}
          <DaysFilter value={daySet} onChange={(v) => f.set("thu", WEEK_ORDER.filter((d) => v.has(d)).join(","))} />
          <FilterSelect
            label="Lọc theo môn"
            allLabel="Tất cả môn"
            value={subject === ALL ? "" : subject}
            onChange={(v) => f.set("mon", v)}
            options={(readOnly ? usedSubjects : SUBJECTS).map((s) => ({ value: s, label: s }))}
          />
          <FilterSelect
            label="Lọc theo phòng"
            allLabel="Tất cả phòng"
            value={room === ALL ? "" : room}
            onChange={(v) => f.set("phong", v)}
            options={usedRooms.map((r) => ({ value: r, label: r, count: baseClasses.filter((c) => c.room === r).length }))}
          />
          {!readOnly ? (
            <label className="col-span-2 flex h-10 cursor-pointer items-center gap-2 text-sm whitespace-nowrap sm:px-1">
              <Switch checked={onlyFree} onCheckedChange={(v) => f.set("con", v)} />
              Chỉ lớp còn chỗ
            </label>
          ) : null}
          <ClearFilters show={filtered} onClear={f.clear} />
        </FilterBar>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-sm text-muted">
            {readOnly ? (
              filtered ? (
                <>
                  Đang lọc: <span className="font-medium text-foreground tabular-nums">{weekCount}</span> buổi dạy khớp
                </>
              ) : (
                <>
                  Lịch dạy cố định <span className="font-medium text-foreground tabular-nums">{regularCount}</span> buổi/tuần · Tuần này{" "}
                  <span className="font-medium text-foreground tabular-nums">{weekCount}</span> buổi
                </>
              )
            ) : filtered ? (
              <>
                Đang lọc: <span className="font-medium text-foreground tabular-nums">{weekCount}</span> buổi khớp ·{" "}
                {shownFree ? <Badge tone="success">còn {shownFree} chỗ</Badge> : <span className="font-medium text-foreground">không còn chỗ</span>} trong các lớp này
              </>
            ) : (
              <>
                Lịch cố định <span className="font-medium text-foreground tabular-nums">{regularCount}</span> buổi/tuần · Tổng chỗ trống:{" "}
                <span className="font-medium text-foreground tabular-nums">{totalFree}</span> (nhóm tối đa {MAX_GROUP})
              </>
            )}
          </p>
          {days.length > 1 && view === "ngay" ? (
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

      {teacherClashed ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-4 py-2.5 text-sm text-[var(--warning)]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="text-pretty">
            {teacherClashed} lớp trùng giáo viên với lớp khác cùng giờ trong tuần này.
            {readOnly ? "" : " Ngày có lớp trùng có nhãn cam; mở ngày đó và bấm ⋯ để sửa."}
          </p>
        </div>
      ) : null}

      {days.length && view === "phong" ? (
        <RoomView days={days} room={room === ALL ? "" : room} menu={readOnly ? undefined : actions.menu} readOnly={readOnly} />
      ) : days.length ? (
        days.map((d) => (
          <DayCard
            key={d.date}
            weekday={d.weekday}
            date={d.date}
            list={d.list}
            clashes={d.byClass}
            open={isOpen(d)}
            onToggle={() => toggle(d.weekday)}
            menu={readOnly ? undefined : actions.menu}
            readOnly={readOnly}
          />
        ))
      ) : (
        <Card>
          {isTeacher && !myTeacherId ? (
            <EmptyState
              icon={CalendarX2}
              title="Tài khoản chưa được gắn với giáo viên nào. Nhờ quản trị viên gắn trong Tài khoản."
            />
          ) : baseClasses.length ? (
            <EmptyState
              icon={CalendarX2}
              title={filtered ? "Không có buổi nào khớp bộ lọc" : "Tuần này chưa có buổi dạy nào"}
              description={filtered ? "Thử bỏ bớt điều kiện lọc, hoặc xem tuần khác." : "Thử chuyển sang tuần khác để xem lịch dạy."}
              action={filtered ? <Button onClick={f.clear}>Xoá lọc</Button> : null}
            />
          ) : (
            <EmptyState
              icon={CalendarPlus}
              title={readOnly ? "Chưa có lịch dạy nào" : "Chưa có buổi học nào"}
              description={readOnly ? "Bạn chưa được phân công buổi dạy nào ở chi nhánh này." : "Thêm buổi học cố định theo thứ, gán học viên và giáo viên."}
              action={
                readOnly ? null : (
                  <Button variant="default" onClick={() => actions.edit(null, { weekday: String(firstDay ?? 1) })}>
                    <Plus /> Thêm buổi học
                  </Button>
                )
              }
            />
          )}
        </Card>
      )}

      {!readOnly ? (
        <p className="text-sm text-pretty text-muted">
          Dạy thay hoặc cho lớp nghỉ một ngày: bấm ⋯ ở dòng lớp, chọn Đổi GV. Chỉ áp dụng cho đúng ngày đó của tuần đang xem; lịch cố định các tuần khác không đổi.
        </p>
      ) : null}

      <SubsCard onAdd={readOnly ? undefined : () => setSubOpen(true)} readOnly={readOnly} teacherId={myTeacherId || undefined} />

      {!readOnly ? (
        <>
          {actions.dialogs}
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
        </>
      ) : null}
    </div>
  )
}
