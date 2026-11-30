/* Điểm danh theo ngày — việc chính hằng ngày.
   HV: Có mặt (trừ buổi) · Phép (không trừ) · Không phép (trừ buổi) · Học bù (trừ buổi). Bấm lại nút đang chọn để bỏ.
   GV: tự "Có dạy" khi có HV C/K/B; chọn tay Dạy bù / Vắng; đổi GV = dạy thay cho riêng ngày đó. */
import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router"
import { CalendarX2, Check, CheckCheck, ChevronsDownUp, Clock, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Badge, Card, DateNav, DatePicker, EmptyState, Subject, TimeInput } from "@/components/common"
import { useNow } from "@/components/overview/use-now"
import { Segmented } from "@/components/schedule/shared"
import { StudentLink } from "@/components/student-panel"
import { MonthMatrix } from "@/components/attendance/month-matrix"
import { FormDialog } from "@/components/form-dialog"
import { MARK_LABEL } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import {
  classType,
  effectiveTeacherStatus,
  lateDeduction,
  lateMinutes,
  live,
  rate,
  sessionTeacherId,
} from "@/lib/domain"
import { hoursFmt, money, pad, timeToMin, today, weekday } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow, MarkStatus, TeacherStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

const MARKS: { v: MarkStatus; label: string; on: string }[] = [
  { v: "P", label: MARK_LABEL.P, on: "border-transparent bg-[var(--success-bg)] text-[var(--success)]" },
  { v: "L", label: MARK_LABEL.L, on: "border-transparent bg-[var(--warning-bg)] text-[var(--warning)]" },
  { v: "A", label: MARK_LABEL.A, on: "border-transparent bg-[var(--error-bg)] text-[var(--error-strong)]" },
  { v: "B", label: MARK_LABEL.B, on: "border-transparent bg-primary-light text-primary" },
]
const T_STATUS: { v: TeacherStatus; label: string }[] = [
  { v: "P", label: "Có dạy" },
  { v: "M", label: "Dạy bù" },
  { v: "A", label: "Vắng" },
]
const MARK_TONE = { P: "success", L: "warning", A: "danger", B: "primary" } as const
type Timing = "live" | "soon" | null

const nowHHMM = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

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
  const mut = useMutations()
  const s = m.session(date, c.id)
  const marks = m.marks(date, c.id)
  const eff = effectiveTeacherStatus(m, date, c.id)
  const tid = sessionTeacherId(m, date, c)
  const teacher = m.teacher(tid)
  const off = s?.teacher_status === "A" && (s.teacher_id ?? c.teacher_id) === c.teacher_id
  const sub = !!(c.teacher_id && tid && tid !== c.teacher_id)
  const students = c.student_ids.map((id) => m.student(id)).filter((x) => !!x && !x.deleted_at)
  const done = students.filter((x) => marks.has(x!.id)).length
  const lm = lateMinutes(s, c)
  const ded = teacher ? lateDeduction(m.settings, lm, teacher, classType(c)) : 0
  const setSession = (changes: Parameters<typeof mut.setSession>[4]) => mut.setSession(date, c.id, c.teacher_id, s, changes)
  const timingBadge = timing === "live" ? <Badge tone="primary">Đang học</Badge> : timing === "soon" ? <Badge>Sắp học</Badge> : null

  if (collapsed)
    return (
      <Card id={`lop-${c.id}`} className="scroll-mt-36">
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="mt-0.5 w-11 shrink-0 text-sm font-semibold text-muted tabular-nums">{c.start_time}</span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <Subject name={c.subject} className="font-medium" />
                <Badge tone="success">
                  <Check className="size-3" aria-hidden /> Đã điểm danh
                </Badge>
                {timingBadge}
              </p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {students.map((x) => {
                  const st = marks.get(x!.id)
                  return (
                    <span key={x!.id} className="inline-flex min-w-0 items-center gap-1.5 text-xs">
                      <StudentLink id={x!.id} name={x!.name} className="min-h-6 font-normal" />
                      {st ? <Badge tone={MARK_TONE[st]}>{MARK_LABEL[st]}</Badge> : null}
                    </span>
                  )
                })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pl-14 sm:pl-0">
            <span className="min-w-0 truncate text-xs text-muted">
              {off ? "GV nghỉ" : teacher?.name ?? "Chưa có GV"}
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
    <Card id={`lop-${c.id}`} className={cn("scroll-mt-36 overflow-hidden", timing === "live" && "border-primary/30")}>
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:px-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="mt-0.5 shrink-0 text-sm font-semibold tabular-nums">
            {c.start_time}
            <span className="block text-xs font-normal text-muted">{c.end_time}</span>
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-pretty">
              <Subject name={c.subject} className="mr-1.5 align-middle font-semibold" />
              {timingBadge ? <span className="mr-1.5 inline-block align-middle">{timingBadge}</span> : null}
              {students.length ? (
                students.map((x, i) => (
                  <span key={x!.id}>
                    <span className="whitespace-nowrap">
                      {i === 0 ? <span className="font-normal text-muted">· </span> : null}
                      <StudentLink id={x!.id} name={x!.name} className="min-h-6 align-middle font-normal text-foreground/80" />
                      {i < students.length - 1 ? <span className="font-normal text-muted">,</span> : null}
                    </span>{" "}
                  </span>
                ))
              ) : (
                <span className="font-normal text-muted">· Chưa có học viên</span>
              )}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted">
              {[c.room, c.level, c.note].filter(Boolean).join(" · ") || "—"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={off ? "__off" : tid || "__none"}
            onValueChange={(v) => {
              if (v === "__off") void setSession({ teacher_id: c.teacher_id, teacher_status: "A" })
              else void setSession({ teacher_id: v === "__none" ? null : v, teacher_status: s?.teacher_status === "A" ? "" : s?.teacher_status })
            }}
          >
            <SelectTrigger className={cn("w-44", (sub || off) && "border-[var(--warning)] text-[var(--warning)]")} aria-label="Giáo viên đứng lớp">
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
          {!off ? (
            <div className="flex h-10 items-center rounded-xl border border-border-strong bg-surface p-1" role="group" aria-label="Điểm danh giáo viên">
              {T_STATUS.map((o) => {
                const active = eff === o.v
                return (
                  <button
                    key={o.v}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void setSession({ teacher_status: s?.teacher_status === o.v ? "" : o.v })}
                    className={cn(
                      "h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors",
                      active
                        ? o.v === "A"
                          ? "bg-[var(--error-bg)] text-[var(--error-strong)]"
                          : "bg-[var(--success-bg)] text-[var(--success)]"
                        : "text-muted hover:bg-item-hover hover:text-foreground",
                    )}
                    title={active && !s?.teacher_status ? "Tự tính vì có học viên đi học" : undefined}
                  >
                    {o.label}
                    {active && !s?.teacher_status ? " · tự động" : ""}
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>
      </div>

      {(sub || off) && (
        <div className="border-b border-border bg-[var(--warning-bg)] px-4 py-2 text-xs text-[var(--warning)] sm:px-5">
          {off ? `GV nghỉ ngày này, lớp không có giáo viên. ${m.teacher(c.teacher_id)?.name ?? ""} không có lương buổi này.` : `${teacher?.name} dạy thay cho ${m.teacher(c.teacher_id)?.name ?? "GV theo lịch"} (chỉ ngày này).`}
        </div>
      )}

      {(eff === "P" || eff === "M") && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5 sm:px-5">
          <Clock className="size-4 text-muted" aria-hidden />
          <Label htmlFor={`arr-${c.id}`} className="text-sm text-muted">
            Giờ GV đến
          </Label>
          <TimeInput id={`arr-${c.id}`} value={s?.arrival_time ?? ""} onChange={(v) => void setSession({ arrival_time: v })} placeholder={c.start_time} className="h-8 w-20 rounded-lg" />
          <Button size="sm" variant="ghost" onClick={() => void setSession({ arrival_time: nowHHMM() })}>
            Bây giờ
          </Button>
          {s?.arrival_time ? (
            lm > 0 ? (
              <Badge tone="danger">
                Trễ {lm} phút{ded ? ` · trừ ${money(ded)}` : " · trong thời gian miễn trừ"}
              </Badge>
            ) : (
              <Badge tone="success">Đúng giờ</Badge>
            )
          ) : null}
        </div>
      )}

      {students.length ? (
        <ul className="divide-y divide-border">
          {students.map((st) => {
            const x = st!
            const cur = marks.get(x.id)
            const rem = m.remaining.get(x.id) ?? 0
            return (
              <li key={x.id} className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:px-5">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <StudentLink id={x.id} name={x.name} className="min-h-6 text-sm" />
                  <span className={cn("shrink-0 text-xs tabular-nums", rem <= 1 ? "font-medium text-[var(--error-strong)]" : "text-muted")}>còn {rem} buổi</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:flex" role="group" aria-label={`Điểm danh ${x.name}`}>
                  {MARKS.map((o) => (
                    <button
                      key={o.v}
                      type="button"
                      aria-pressed={cur === o.v}
                      onClick={() => {
                        onTouch()
                        void mut.setMark(date, c.id, x.id, cur === o.v ? null : o.v)
                      }}
                      className={cn(
                        "h-9 cursor-pointer rounded-lg border px-0.5 text-[11px] leading-tight font-medium whitespace-nowrap transition-colors sm:min-w-[84px] sm:px-2.5 sm:text-xs",
                        cur === o.v ? o.on : "border-border-strong bg-surface text-muted hover:bg-button-hover hover:text-foreground",
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-muted sm:px-5">Lớp chưa có học viên. Thêm học viên ở Lịch học.</p>
      )}

      {students.length ? (
        <div className="flex items-center gap-2 px-4 py-2.5 sm:px-5">
          <span className="text-xs text-muted tabular-nums">
            Đã điểm danh {done}/{students.length}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => {
              onTouch()
              void mut.setMarks(date, c.id, students.map((x) => x!.id), "P")
            }}
          >
            <CheckCheck /> Tất cả có mặt
          </Button>
          {done === students.length ? (
            <Button size="sm" variant="ghost" onClick={onCollapse}>
              <ChevronsDownUp /> Thu gọn
            </Button>
          ) : null}
        </div>
      ) : null}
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
      <div className="flex items-center gap-2 px-4 py-3 sm:px-5">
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
  const wd = weekday(date)
  const isToday = date === now.date
  const list = useMemo(
    () => m.classes.filter((c) => showAll || c.weekday === wd).sort((a, b) => a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject)),
    [m.classes, showAll, wd],
  )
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
          label={<DatePicker value={date} onChange={(d) => d && setDate(d)} className="w-auto max-w-52 font-medium sm:max-w-60" />}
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
      <p className="text-sm text-muted">
        {list.length ? (
          <>
            <span className="font-medium text-foreground tabular-nums">{list.length}</span> buổi {showAll ? "(tất cả lớp, để điểm danh bù)" : "theo lịch"} · đã điểm danh xong{" "}
            <span className="font-medium text-foreground tabular-nums">{doneIds.size}</span>
          </>
        ) : null}
      </p>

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
