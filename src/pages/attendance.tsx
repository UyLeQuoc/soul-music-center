/* Điểm danh theo ngày — việc chính hằng ngày.
   HV: Có mặt (trừ buổi) · Phép (không trừ) · Không phép (trừ buổi) · Học bù (trừ buổi). Bấm lại nút đang chọn để bỏ.
   GV: tự "Có dạy" khi có HV C/K/B; chọn tay Dạy bù / Vắng; đổi GV = dạy thay cho riêng ngày đó. */
import { useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { CalendarX2, CheckCheck, Clock, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Badge, Card, DateNav, DatePicker, EmptyState, Subject, TimeInput, dayTitle } from "@/components/common"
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
import { hoursFmt, money, pad, today, weekday } from "@/lib/format"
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
const nowHHMM = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function ClassCard({ c, date }: { c: ClassRow; date: string }) {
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

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:px-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="mt-0.5 shrink-0 text-sm font-semibold tabular-nums">
            {c.start_time}
            <span className="block text-xs font-normal text-muted">{c.end_time}</span>
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-pretty">
              <Subject name={c.subject} className="mr-1.5 align-middle font-semibold" />
              <span className="text-foreground/80">· {students.map((x) => x!.name).join(", ") || "Chưa có học viên"}</span>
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
                  <span className="truncate text-sm font-medium">{x.name}</span>
                  <span className={cn("shrink-0 text-xs tabular-nums", rem <= 1 ? "font-medium text-[var(--error-strong)]" : "text-muted")}>còn {rem} buổi</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:flex" role="group" aria-label={`Điểm danh ${x.name}`}>
                  {MARKS.map((o) => (
                    <button
                      key={o.v}
                      type="button"
                      aria-pressed={cur === o.v}
                      onClick={() => void mut.setMark(date, c.id, x.id, cur === o.v ? null : o.v)}
                      className={cn(
                        "h-9 cursor-pointer rounded-lg border px-1 text-xs leading-tight font-medium transition-colors sm:min-w-[84px] sm:px-2.5 sm:whitespace-nowrap",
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
            onClick={() => void mut.setMarks(date, c.id, students.map((x) => x!.id), "P")}
          >
            <CheckCheck /> Tất cả có mặt
          </Button>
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

export default function AttendancePage() {
  const m = useM()
  const [params, setParams] = useSearchParams()
  const date = params.get("ngay") ?? today()
  const setDate = (d: string) => setParams((p) => (p.set("ngay", d), p), { replace: true })
  const [showAll, setShowAll] = useState(false)
  const wd = weekday(date)
  const list = useMemo(
    () => m.classes.filter((c) => showAll || c.weekday === wd).sort((a, b) => a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject)),
    [m.classes, showAll, wd],
  )
  const doneCount = list.filter((c) => effectiveTeacherStatus(m, date, c.id) || m.marks(date, c.id).size).length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <DateNav value={date} onChange={setDate} label={<span className="hidden sm:inline">{dayTitle(date)}</span>} />
        <div className="flex flex-wrap items-center gap-3 lg:ml-auto">
          <DatePicker value={date} onChange={(d) => d && setDate(d)} className="w-52 sm:hidden" />
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Switch checked={showAll} onCheckedChange={setShowAll} />
            Hiện tất cả lớp
          </label>
        </div>
      </div>
      <p className="text-sm text-muted">
        {list.length ? (
          <>
            <span className="font-medium text-foreground tabular-nums">{list.length}</span> buổi {showAll ? "(tất cả lớp, để điểm danh bù)" : "theo lịch"} · đã điểm danh{" "}
            <span className="font-medium text-foreground tabular-nums">{doneCount}</span>
          </>
        ) : null}
      </p>

      {list.length ? (
        list.map((c) => <ClassCard key={c.id} c={c} date={date} />)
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
