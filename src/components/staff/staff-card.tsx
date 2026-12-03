/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Thẻ nhân viên ở Tổng quan (đề xuất của Hoan 02/12/2026, có hình minh hoạ):
   tên người trong ca (máy lễ tân dùng chung tài khoản "Soul Music Center"), Check in / Check out theo lịch làm,
   KPI doanh thu + học viên mới, việc cần làm hôm nay.
   Về sớm phải "Xin về sớm", quản trị viên xác nhận (khối "Ca làm hôm nay" ở Tổng quan của quản trị viên). */
import { useState } from "react"
import { Link } from "react-router"
import { Check, Clock, LogIn, LogOut, Timer, UserRound } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge, Card, CardHeader } from "@/components/common"
import { FormDialog } from "@/components/form-dialog"
import { useNow } from "@/components/overview/use-now"
import { PersonAvatar } from "@/components/person-avatar"
import { useAuth } from "@/lib/auth"
import { useMutations } from "@/lib/data"
import { live } from "@/lib/domain"
import { DAYS, thisMonth, vd, weekday } from "@/lib/format"
import { useM } from "@/lib/model-context"
import {
  checkInRow,
  checkOf,
  checkOutChanges,
  dutyList,
  hShort,
  isDone,
  isOpenShift,
  kpiMeta,
  kpisFor,
  needsEarlyApproval,
  nowHHMM,
  periodKey,
  planOf,
  shiftsOn,
  tasksOn,
  toHHMM,
  toMin,
  withEarly,
  type Duty,
} from "@/lib/staff-ops"
import type { StaffShift, Task } from "@/lib/types"
import { cn } from "@/lib/utils"
import { ProgressBar, kpiShort } from "./tasks-kpi"

/** Trạng thái chấm công một dòng: "Vào 15:27 · trễ 3 phút", "Đã ra 20:45 · thêm 15 phút"… */
export function checkText(x: StaffShift) {
  const c = checkOf(x)
  if (!c) return `${x.start_time}–${x.end_time} (nhập tay)`
  const parts = [`Vào ${c.in}`]
  if (c.late) parts.push(`trễ ${c.late} phút`)
  if (c.out) parts.push(`ra ${c.out}`)
  if (c.early_min) parts.push(`về sớm ${c.early_min} phút${c.early?.status === "ok" ? " (đã duyệt)" : ""}`)
  if (c.over) parts.push(`ở thêm ${c.over} phút`)
  return parts.join(" · ")
}

export function StaffCard() {
  const m = useM()
  const mut = useMutations()
  const { isAdmin } = useAuth()
  const now = useNow()
  const date = now.date
  const duties = dutyList(m, date, now.minutes)
  const staff = live(m.db.staff).slice().sort((a, b) => a.name.localeCompare(b.name, "vi"))
  const [pickId, setPickId] = useState("")
  const [earlyOpen, setEarlyOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const current: Duty | undefined = duties.find((d) => d.staff.id === pickId) ?? (pickId ? undefined : duties[0])
  const person = current?.staff ?? staff.find((s) => s.id === pickId)
  if (!staff.length) return null

  const open = person ? shiftsOn(m, date, person.id).find(isOpenShift) : undefined
  const done = person ? shiftsOn(m, date, person.id).filter((x) => !isOpenShift(x)) : []
  const block = current?.block
  const at = toHHMM(now.minutes)
  const blockDone = !!block && done.some((x) => checkOf(x)?.plan === `${block.start}-${block.end}`)
  const early = open ? checkOf(open)?.early : undefined
  const mustAsk = !!open && !isAdmin && needsEarlyApproval(open, at)

  const checkIn = async () => {
    if (!person) return
    setBusy(true)
    try {
      const t = nowHHMM()
      await mut.save("staff_shifts", checkInRow(person.id, date, t, blockDone ? undefined : block) as Record<string, unknown>)
      const late = block && !blockDone ? Math.max(0, toMin(t) - toMin(block.start)) : 0
      toast.success(`${person.name} check in ${t}${late ? ` · trễ ${late} phút` : ""}`)
    } finally {
      setBusy(false)
    }
  }
  const checkOut = async () => {
    if (!open || !person) return
    setBusy(true)
    try {
      const t = nowHHMM()
      const ch = checkOutChanges(open, t)
      await mut.patch("staff_shifts", open.id, ch as Record<string, unknown>)
      const ci = (ch.meta as { ci: { over?: number } }).ci
      toast.success(`${person.name} check out ${t}${ci.over ? ` · ở thêm ${ci.over} phút (tính riêng)` : ""}`)
    } finally {
      setBusy(false)
    }
  }

  const ym = thisMonth()
  const kpis = person ? kpisFor(m, person.id, ym) : []
  const shownKpis = [...kpis].sort((a, b) => ["revenue", "new_students", "renewals", "leads", "posts"].indexOf(a.kpi.kind) - ["revenue", "new_students", "renewals", "leads", "posts"].indexOf(b.kpi.kind)).slice(0, 2)
  const tasks = tasksOn(m, date, person?.id ?? "")
  const doneCount = tasks.filter((t) => isDone(t, date)).length
  const toggle = async (t: Task, v: boolean) => {
    const k = periodKey(t, date)
    const next = { ...(t.done ?? {}) }
    if (v) next[k] = { by: person?.name ?? "", at: new Date().toISOString() }
    else delete next[k]
    await mut.patch("tasks", t.id, { done: next })
  }

  const statusLine = open
    ? `Đã check in ${checkOf(open)?.in}${checkOf(open)?.plan ? ` · ca ${hShort(planOf(checkOf(open)!)!.start)}–${hShort(planOf(checkOf(open)!)!.end)}` : ""}`
    : done.length && (!block || blockDone)
      ? `Đã xong ca · ${checkOf(done[done.length - 1])?.in ?? done[done.length - 1].start_time}–${checkOf(done[done.length - 1])?.out ?? done[done.length - 1].end_time}`
      : block
        ? `Chưa check in · Ca làm bắt đầu ${block.start}${block.src === "cover" ? " (làm thay)" : ""}`
        : "Hôm nay không có lịch làm"

  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        {person ? <PersonAvatar name={person.name} seed={person.id} size={44} /> : <UserRound className="size-10 text-muted" aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted tabular-nums">
            Xin chào, {DAYS[weekday(date)]} {vd(date)}
          </p>
          <p className="text-lg font-semibold">{person?.name ?? "Chưa có ai trong ca"}</p>
        </div>
        <Select value={person?.id ?? ""} onValueChange={setPickId}>
          <SelectTrigger className="h-9 w-full text-sm sm:w-auto sm:max-w-64" aria-label="Đổi người trong ca">
            <SelectValue placeholder="Chọn tên…" />
          </SelectTrigger>
          <SelectContent>
            {duties.map((d) => (
              <SelectItem key={d.staff.id} value={d.staff.id}>
                {d.staff.name}
                {d.block ? <span className="ml-1 text-muted tabular-nums">· {hShort(d.block.start)}–{hShort(d.block.end)}</span> : null}
              </SelectItem>
            ))}
            {staff
              .filter((s) => !duties.some((d) => d.staff.id === s.id))
              .map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name} <span className="ml-1 text-muted">· không có lịch</span>
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
          <div>
            <p className="text-sm font-semibold">Chấm công hôm nay</p>
            <p className="text-xs text-pretty text-muted tabular-nums">{statusLine}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button className="bg-[var(--success)] text-white hover:bg-[var(--success)]/90 disabled:bg-secondary disabled:text-muted" disabled={!person || !!open || busy} onClick={() => void checkIn()}>
              <LogIn /> Check in
            </Button>
            {mustAsk ? (
              early?.status === "pending" ? (
                <Button variant="outline" disabled>
                  <Timer /> Chờ duyệt
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setEarlyOpen(true)}>
                  <Clock /> Xin về sớm
                </Button>
              )
            ) : (
              <Button variant="outline" disabled={!open || busy} onClick={() => void checkOut()}>
                <LogOut /> Check out
              </Button>
            )}
          </div>
          {open && early ? (
            <p className={cn("text-xs", early.status === "ok" ? "text-[var(--success)]" : early.status === "no" ? "text-[var(--error-strong)]" : "text-[var(--warning)]")}>
              {early.status === "pending"
                ? `Đã xin về lúc ${early.at}, chờ quản trị viên xác nhận.`
                : early.status === "ok"
                  ? `Quản trị viên đã đồng ý cho về lúc ${early.at}.`
                  : "Quản trị viên chưa đồng ý về sớm."}
            </p>
          ) : mustAsk ? (
            <p className="text-xs text-muted">Chưa tới giờ hết ca ({planOf(checkOf(open!)!)?.end}). Về sớm cần quản trị viên xác nhận.</p>
          ) : null}
        </div>
        {shownKpis.length ? (
          shownKpis.map((k) => {
            const meta = kpiMeta(k.kpi.kind)
            const left = Math.max(0, Number(k.kpi.target) - k.actual)
            return (
              <div key={k.kpi.id} className="flex flex-col gap-2 rounded-xl border border-border p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold">
                    KPI {meta.label.toLowerCase()} tháng {Number(ym.slice(5))}
                    {k.center ? <span className="font-normal text-muted"> · cả trung tâm</span> : null}
                  </p>
                  <p className={cn("text-xl font-semibold tabular-nums", k.pct >= 100 ? "text-[var(--success)]" : "text-primary")}>{k.pct}%</p>
                </div>
                <p className="text-xs text-muted tabular-nums">
                  {kpiShort(k.kpi.kind, k.actual)} / {kpiShort(k.kpi.kind, Number(k.kpi.target))}
                  {meta.money ? " đ" : ` ${meta.unit}`}
                  {left ? ` · còn thiếu ${kpiShort(k.kpi.kind, left)}${meta.money ? " đ" : ` ${meta.unit}`}` : " · đã đạt"}
                </p>
                <ProgressBar pct={k.pct} className="mt-auto" />
              </div>
            )
          })
        ) : (
          <div className="flex flex-col justify-center gap-1 rounded-xl border border-dashed border-border-strong p-4 text-sm text-muted md:col-span-2">
            <p className="font-medium text-foreground">Chưa có KPI tháng này</p>
            <p className="text-pretty">
              Quản trị viên đặt KPI doanh thu, học viên mới ở{" "}
              <Link to="/nhan-vien?xem=viec" className="font-medium text-primary hover:underline">
                Nhân viên → Việc & KPI
              </Link>
              .
            </p>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <p className="text-sm font-semibold">Việc cần làm hôm nay</p>
          <span className="ml-auto text-xs text-muted tabular-nums">
            {doneCount}/{tasks.length} hoàn thành
          </span>
        </div>
        {tasks.length ? (
          <ul className="divide-y divide-border">
            {tasks.map((t) => {
              const d = isDone(t, date)
              const info = t.done?.[periodKey(t, date)]
              return (
                <li key={t.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-item-hover">
                    <Checkbox checked={d} onCheckedChange={(v) => void toggle(t, !!v)} aria-label={t.title} />
                    <span className="w-12 shrink-0 text-sm font-medium text-primary tabular-nums">{t.due_time || "—"}</span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className={cn(d && "text-muted line-through")}>{t.title}</span>
                      {!t.repeat && t.due_date < date ? <span className="ml-1.5 text-xs text-[var(--error-strong)] no-underline">quá hạn {vd(t.due_date)}</span> : null}
                      {t.repeat === "week" ? <span className="ml-1.5 text-xs text-muted">· trong tuần</span> : t.repeat === "month" ? <span className="ml-1.5 text-xs text-muted">· trong tháng</span> : null}
                      {d && info?.by ? <span className="ml-1.5 text-xs text-muted no-underline">· {info.by}</span> : null}
                    </span>
                    {t.tag ? <Badge tone="primary">{t.tag}</Badge> : null}
                  </label>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="px-4 py-4 text-sm text-muted">
            Không có việc nào được giao.{" "}
            <Link to="/nhan-vien?xem=viec" className="font-medium text-primary hover:underline">
              Giao việc
            </Link>
          </p>
        )}
      </div>

      {open ? (
        <FormDialog
          open={earlyOpen}
          onOpenChange={setEarlyOpen}
          title="Xin về sớm"
          description={`Ca làm tới ${planOf(checkOf(open)!)?.end ?? ""}. Quản trị viên xác nhận xong thì bấm Check out được.`}
          fields={[
            { key: "at", label: "Về lúc", type: "time", required: true, half: true },
            { key: "reason", label: "Lý do", required: true, placeholder: "VD: Đi khám bệnh" },
          ]}
          initial={{ at: toHHMM(Math.min(now.minutes + 10, 23 * 60 + 59)), reason: "" }}
          onSubmit={async (v) => {
            await mut.patch("staff_shifts", open.id, withEarly(open, { status: "pending", at: String(v.at), reason: String(v.reason), asked: new Date().toISOString() }) as Record<string, unknown>, "Đã gửi, chờ quản trị viên xác nhận")
          }}
          submitLabel="Gửi xin về sớm"
        />
      ) : null}
    </Card>
  )
}

/** Quản trị viên: ca làm hôm nay của từng nhân viên + xác nhận xin về sớm. */
export function ShiftsToday() {
  const m = useM()
  const mut = useMutations()
  const { canSee } = useAuth()
  const now = useNow()
  const date = now.date
  const duties = dutyList(m, date, now.minutes)
  const shifts = shiftsOn(m, date)
  const byStaff = new Map<string, StaffShift[]>()
  for (const x of shifts) byStaff.set(x.staff_id, [...(byStaff.get(x.staff_id) ?? []), x])
  const extra = live(m.db.staff).filter((s) => byStaff.has(s.id) && !duties.some((d) => d.staff.id === s.id))
  const rows = [...duties.map((d) => ({ s: d.staff, block: d.block })), ...extra.map((s) => ({ s, block: undefined }))]
  const pending = shifts.filter((x) => checkOf(x)?.early?.status === "pending")
  // Ca ngày trước còn mở (quên check out): đang tính 0 giờ, cần quản trị viên sửa giờ ra.
  const forgot = live(m.db.staffShifts).filter((x) => x.shift_date < date && isOpenShift(x)).sort((a, b) => b.shift_date.localeCompare(a.shift_date))
  if (!rows.length && !pending.length && !forgot.length) return null
  const decide = (x: StaffShift, ok: boolean) =>
    mut.patch("staff_shifts", x.id, withEarly(x, { ...checkOf(x)!.early!, status: ok ? "ok" : "no", by: "Quản trị viên" }) as Record<string, unknown>, ok ? "Đã đồng ý cho về sớm" : "Đã từ chối")
  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={Clock}
        title="Ca làm hôm nay"
        description="Theo lịch làm việc và giờ check in / check out thật."
        actions={
          canSee("/bao-cao") ? (
            <Button asChild size="sm" variant="ghost">
              <Link to="/bao-cao#nhan-vien">Xem báo cáo</Link>
            </Button>
          ) : null
        }
      />
      {pending.map((x) => {
        const s = m.db.staff.find((y) => y.id === x.staff_id)
        const e = checkOf(x)!.early!
        return (
          <div key={x.id} className="mx-4 mb-2 flex flex-col gap-2 rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-3 py-2.5 sm:mx-5 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-sm text-pretty">
              <span className="font-semibold">{s?.name}</span> xin về sớm lúc <span className="font-medium tabular-nums">{e.at}</span>
              {planOf(checkOf(x)!) ? <span className="text-muted tabular-nums"> (ca tới {planOf(checkOf(x)!)!.end})</span> : null}: {e.reason}
            </p>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => void decide(x, false)}>
                Từ chối
              </Button>
              <Button size="sm" variant="default" onClick={() => void decide(x, true)}>
                <Check /> Xác nhận
              </Button>
            </div>
          </div>
        )
      })}
      {forgot.map((x) => {
        const s = m.db.staff.find((y) => y.id === x.staff_id)
        return (
          <div key={x.id} className="mx-4 mb-2 flex flex-col gap-2 rounded-lg border border-[var(--error-border)] bg-[var(--error-bg)] px-3 py-2.5 sm:mx-5 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-sm text-pretty text-[var(--error-strong)]">
              <span className="font-semibold">{s?.name}</span> quên check out ngày {vd(x.shift_date)} (vào {checkOf(x)?.in}). Ca này đang tính 0 giờ.
            </p>
            <Button asChild size="sm" variant="outline" className="shrink-0">
              <Link to={`/nhan-vien?xem=ngay&ngay=${x.shift_date}`}>Sửa giờ ra</Link>
            </Button>
          </div>
        )
      })}
      <ul className="divide-y divide-border border-t border-border">
        {rows.map(({ s, block }) => {
          const list = byStaff.get(s.id) ?? []
          const open = list.find(isOpenShift)
          const last = list[list.length - 1]
          const late = !list.length && block && now.minutes > toMin(block.start) + 5
          return (
            <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
              <PersonAvatar name={s.name} seed={s.id} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.name}</p>
                <p className="truncate text-xs text-muted tabular-nums">
                  {block ? `Lịch ${hShort(block.start)}–${hShort(block.end)}${block.src === "cover" ? " · làm thay" : ""}` : "Không có lịch"}
                  {last ? ` · ${checkText(last)}` : ""}
                </p>
              </div>
              {open ? (
                <Badge tone="success">Đang làm</Badge>
              ) : last ? (
                <Badge>Đã về</Badge>
              ) : late ? (
                <Badge tone="danger">Chưa check in</Badge>
              ) : (
                <Badge>Chưa tới ca</Badge>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

