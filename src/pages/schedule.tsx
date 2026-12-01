/* Lịch học theo tuần (vCls của app cũ): mỗi thứ một card đóng / mở được (mở sẵn hôm nay), lớp xếp theo giờ,
   chỗ trống từng lớp. Mỗi dòng chỉ chữ + một nút ⋯: Đổi GV ngày đó (dạy thay / lớp nghỉ cho đúng NGÀY của tuần
   đang xem, lịch các tuần khác giữ nguyên), Ghi chú, Sửa, Xoá.
   Lớp trùng GV cùng giờ có nhãn cảnh báo ngay trên dòng và trên đầu ngày (không báo trùng phòng: một phòng dạy được nhiều lớp). */
import { useMemo, useState, type ReactNode } from "react"
import { useSearchParams } from "react-router"
import { AlertTriangle, CalendarPlus, CalendarX2, Check, ChevronRight, ChevronsDownUp, ChevronsUpDown, Plus, Repeat, Repeat2, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Badge, Card, CardHeader, DateNav, EmptyState, SearchInput, Subject, dayTitle } from "@/components/common"
import { ALL, ClearFilters, FilterBar, FilterSelect, useUrlFilters } from "@/components/filter-bar"
import { FormDialog, type Values } from "@/components/form-dialog"
import { ClassRows, StudentLinks, dayClashes, dayTeacher, useClassActions, type Clash } from "@/components/schedule/class-rows"
import { classProgress } from "@/components/attendance/class-attendance"
import { RoomView } from "@/components/schedule/room-view"
import { Segmented } from "@/components/schedule/shared"
import { MAX_GROUP, ROOMS, SUBJECTS, TEACHER_STATUS_LABEL } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { classLevel, effectiveTeacherStatus, freeSlots, isFull, isGuestRow, onDay, regularClasses, studentNames, subList } from "@/lib/domain"
import { DAYS, byName, matches, parseDate, shiftDate, today, vd, vdShort, weekRange, WEEK_ORDER } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

const dayOrder = (d: number) => (d + 6) % 7
const sortClasses = (a: ClassRow, b: ClassRow) => dayOrder(a.weekday) - dayOrder(b.weekday) || a.start_time.localeCompare(b.start_time)

/* ---------- Một thứ trong tuần (đóng / mở) ---------- */
function DayCard({ weekday, date, list, clashes, open, onToggle, menu }: {
  weekday: number
  date: string
  list: ClassRow[]
  clashes: Map<string, Clash>
  open: boolean
  onToggle: () => void
  menu: (c: ClassRow, date: string) => ReactNode
}) {
  const m = useM()
  const free = list.reduce((a, c) => a + freeSlots(c), 0)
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
          <ClassRows date={date} list={list} open={att} onToggle={toggleAtt} menu={(c) => menu(c, date)} clashes={clashes} />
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
  const day = f.get("thu") || ALL
  const subject = f.get("mon") || ALL
  const teacher = f.get("gv") || ALL
  const q = f.get("q")
  const onlyFree = f.get("con") === "1"
  const actions = useClassActions()
  const [subOpen, setSubOpen] = useState(false)

  const [w1, w2] = weekRange(week)
  const totalFree = m.classes.reduce((a, c) => a + freeSlots(c), 0)
  const regularCount = regularClasses(m).length
  const usedSubjects = SUBJECTS.filter((s) => m.classes.some((c) => c.subject === s))
  const usedRooms = [...new Set([...ROOMS, ...m.classes.map((c) => c.room).filter(Boolean)])]
  const days = useMemo(
    () =>
      WEEK_ORDER.filter((d) => day === ALL || String(d) === day).map((d) => ({
        weekday: d,
        date: shiftDate(w1, dayOrder(d)),
        list: m.classes
          .filter((c) => {
            const date = shiftDate(w1, dayOrder(d))
            if (!onDay(c, date) || isGuestRow(m, c)) return false
            if (subject !== ALL && c.subject !== subject) return false
            if (room !== ALL && c.room !== room) return false
            if (onlyFree && (c.is_makeup || isFull(c))) return false
            // GV theo lịch hoặc GV thật sự đứng lớp ngày đó (dạy thay cũng tính).
            if (teacher !== ALL && c.teacher_id !== teacher && dayTeacher(m, date, c) !== teacher) return false
            return matches(q, studentNames(m, c), c.subject, c.room, classLevel(m, c), c.note)
          })
          .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject)),
      }))
        .filter((x) => x.list.length)
        .map((x) => {
          // Trùng GV tính trên mọi lớp của ngày (không theo bộ lọc), rồi gắn nhãn cho lớp đang hiện.
          const all = m.classes.filter((c) => onDay(c, x.date))
          return { ...x, ...dayClashes(m, x.date, all) }
        }),
    [m, w1, day, subject, room, onlyFree, teacher, q],
  )
  /* Đếm trên các lớp đang hiện, để bộ lọc không báo trùng của lớp đã bị ẩn. */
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
        <Button variant="default" className="sm:ml-auto" onClick={() => actions.edit(null, { weekday: day === ALL ? "1" : day })}>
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
          <FilterSelect
            label="Lọc theo phòng"
            allLabel="Tất cả phòng"
            value={room === ALL ? "" : room}
            onChange={(v) => f.set("phong", v)}
            options={usedRooms.map((r) => ({ value: r, label: r, count: m.classes.filter((c) => c.room === r).length }))}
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
            {teacherClashed} lớp trùng giáo viên với lớp khác cùng giờ trong tuần này. Ngày có lớp trùng có nhãn cam; mở ngày đó và bấm ⋯ để sửa.
          </p>
        </div>
      ) : null}

      {days.length && view === "phong" ? (
        <RoomView days={days} room={room === ALL ? "" : room} menu={actions.menu} />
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
            menu={actions.menu}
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
                <Button variant="default" onClick={() => actions.edit(null, { weekday: day === ALL ? "1" : day })}>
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
    </div>
  )
}
