/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Báo cáo (mục Quản lý), đề xuất của Hoan 02/12/2026:
   - Bấm một GV trong "Đánh giá giáo viên": thả xuống các buổi đã dạy (dạy ai, mấy giờ, bao lâu).
   - "Nhân viên": đi trễ, về sớm, ở lại thêm, quên check out, vắng ca, KPI — để quản trị viên xét thưởng / tăng lương. */
import { IdCard } from "lucide-react"
import { Badge, Card, CardHeader } from "@/components/common"
import { DataTable } from "@/components/reports/data-table"
import { PersonAvatar } from "@/components/person-avatar"
import { MARK_CODE } from "@/lib/constants"
import { live, sessionPay, staffShiftHours, type Model } from "@/lib/domain"
import { DAYS_SHORT, hoursFmt, parseDate, shiftDate, today, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { checkOf, isOpenShift, kpiMeta, kpiProgress, planOf, planOn, toMin, type CheckInfo } from "@/lib/staff-ops"
import type { StaffShift } from "@/lib/types"
import { cn } from "@/lib/utils"
import { OpenClass, classHref } from "./stat-detail"

const dayShort = (d: string) => `${DAYS_SHORT[parseDate(d).getDay()]} ${vdShort(d)}`
const mins = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} giờ ${n % 60 ? `${n % 60} phút` : ""}`.trim() : `${n} phút`)

/* ---------------- Buổi đã dạy của một GV ---------------- */
export function teacherSessions(m: Model, teacherId: string, a: string, b: string) {
  const out = []
  for (const k of m.attendanceKeys) {
    const [d, cid] = k.split("|")
    if (d < a || d > b) continue
    const p = sessionPay(m, d, cid)
    if (!p || p.t.id !== teacherId) continue
    const marks = m.marks(d, cid)
    const ids = [...new Set([...p.c.student_ids, ...marks.keys()])]
    const people = ids.map((id) => ({ name: m.student(id)?.name ?? "(đã xoá)", mark: marks.get(id) }))
    const sub = !!p.c.teacher_id && p.c.teacher_id !== teacherId
    out.push({ d, c: p.c, h: p.h, solo: p.solo, half: p.half, payMin: p.payMin, late: p.lm, makeup: p.e === "M" || p.c.is_makeup, sub, people })
  }
  return out.sort((x, y) => y.d.localeCompare(x.d) || y.c.start_time.localeCompare(x.c.start_time))
}

export function TeacherSessions({ teacherId, a, b }: { teacherId: string; a: string; b: string }) {
  const m = useM()
  const rows = teacherSessions(m, teacherId, a, b)
  if (!rows.length) return <p className="py-2 text-sm text-muted">Kỳ này GV chưa có buổi dạy nào được điểm danh.</p>
  const total = rows.reduce((s, r) => s + r.h, 0)
  return (
    <div className="flex flex-col gap-2 pt-2">
      <p className="text-xs text-muted tabular-nums">
        {rows.length} buổi · {hoursFmt(total)} giờ đứng lớp
      </p>
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-table-head text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Ngày</th>
              <th className="px-3 py-2 font-medium">Giờ</th>
              <th className="px-3 py-2 font-medium">Lớp</th>
              <th className="px-3 py-2 font-medium">Dạy ai</th>
              <th className="px-3 py-2 text-right font-medium">Bao lâu</th>
              <th className="px-3 py-2 font-medium">Ghi chú</th>
              <th className="px-3 py-2"><span className="sr-only">Mở</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={`${r.d}|${r.c.id}`}>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{dayShort(r.d)}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                  {r.c.start_time}–{r.c.end_time}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{r.c.subject}</td>
                <td className="px-3 py-2">
                  <span className="flex flex-wrap gap-x-2 gap-y-0.5">
                    {r.people.map((p, i) => (
                      <span key={i} className={cn(p.mark === "L" || p.mark === "A" ? "text-muted line-through" : "")}>
                        {p.name}
                        {p.mark ? <span className="ml-0.5 text-xs text-muted">({MARK_CODE[p.mark]})</span> : null}
                      </span>
                    ))}
                  </span>
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{r.payMin != null ? `${r.payMin} phút` : `${hoursFmt(r.h)} giờ`}</td>
                <td className="px-3 py-2">
                  <span className="flex flex-wrap gap-1">
                    {r.sub ? <Badge tone="warning">Dạy thay</Badge> : null}
                    {r.makeup ? <Badge tone="primary">Học bù</Badge> : null}
                    {r.half ? <Badge>HV nghỉ KP · 50%</Badge> : null}
                    {r.solo ? <Badge tone="primary">1 HV học · lương 1/1</Badge> : null}
                    {r.payMin != null ? <Badge>Tính {r.payMin} phút</Badge> : null}
                    {r.late ? <Badge tone="danger">Trễ {r.late} phút</Badge> : null}
                  </span>
                </td>
                <td className="px-3 py-2 text-right">
                  <OpenClass to={classHref(m, r.d, r.c)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ---------------- Nhân viên: chuyên cần ---------------- */
interface DayRow {
  d: string
  plan?: { start: string; end: string; cover?: boolean }
  shift?: StaffShift
  ci?: CheckInfo | null
  /** Có lịch mà không check in (ngày đã qua) */
  absent: boolean
  /** Check in rồi nhưng chưa check out, ngày đã qua */
  forgot: boolean
}
function staffDays(m: Model, staffId: string, a: string, b: string): DayRow[] {
  const end = b < today() ? b : today()
  const shifts = live(m.db.staffShifts).filter((x) => x.staff_id === staffId && x.shift_date >= a && x.shift_date <= b)
  const out: DayRow[] = []
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  for (let d = a; d <= end; d = shiftDate(d, 1)) {
    const blocks = planOn(m, "staff", d, true).filter((x) => x.personId === staffId)
    const mine = shifts.filter((x) => x.shift_date === d)
    const used = new Set<string>()
    for (const bl of blocks) {
      const sh = mine.find((x) => !used.has(x.id) && checkOf(x)?.plan === `${bl.start}-${bl.end}`) ?? mine.find((x) => !used.has(x.id))
      if (sh) used.add(sh.id)
      const past = d < today() || (d === today() && nowMin > toMin(bl.end))
      out.push({ d, plan: { start: bl.start, end: bl.end, cover: bl.src === "cover" }, shift: sh, ci: sh ? checkOf(sh) : null, absent: !sh && past, forgot: !!sh && isOpenShift(sh) && d < today() })
    }
    for (const sh of mine) if (!used.has(sh.id)) out.push({ d, shift: sh, ci: checkOf(sh), absent: false, forgot: isOpenShift(sh) && d < today() })
  }
  return out.sort((x, y) => y.d.localeCompare(x.d))
}
export function staffSummary(m: Model, a: string, b: string) {
  const ym = b.slice(0, 7)
  const kpis = live(m.db.kpis ?? []).filter((k) => k.month === ym && k.staff_id)
  return live(m.db.staff)
    .slice()
    .sort((x, y) => x.name.localeCompare(y.name, "vi"))
    .map((s) => {
      const days = staffDays(m, s.id, a, b)
      const worked = days.filter((r) => r.shift)
      const sum = (f: (c: CheckInfo) => number | undefined) => worked.reduce((t, r) => t + (r.ci ? f(r.ci) || 0 : 0), 0)
      const cnt = (f: (c: CheckInfo) => boolean) => worked.filter((r) => r.ci && f(r.ci)).length
      return {
        s,
        days,
        planned: days.filter((r) => r.plan).length,
        worked: worked.length,
        hours: worked.reduce((t, r) => t + staffShiftHours(r.shift!.start_time, r.shift!.end_time), 0),
        lateN: cnt((c) => (c.late ?? 0) > 0),
        lateMin: sum((c) => c.late),
        earlyN: cnt((c) => (c.early_min ?? 0) > 0),
        earlyUnapproved: cnt((c) => (c.early_min ?? 0) > 0 && c.early?.status !== "ok"),
        overMin: sum((c) => c.over),
        overN: cnt((c) => (c.over ?? 0) > 0),
        absent: days.filter((r) => r.absent).length,
        forgot: days.filter((r) => r.forgot).length,
        kpis: kpis.filter((k) => k.staff_id === s.id).map((k) => kpiProgress(m, k)),
      }
    })
}

function StaffDays({ days }: { days: DayRow[] }) {
  if (!days.length) return <p className="py-2 text-sm text-muted">Kỳ này không có lịch làm hay ca nào.</p>
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full text-sm">
        <thead className="bg-table-head text-left text-xs text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">Ngày</th>
            <th className="px-3 py-2 font-medium">Lịch</th>
            <th className="px-3 py-2 font-medium">Vào</th>
            <th className="px-3 py-2 font-medium">Ra</th>
            <th className="px-3 py-2 text-right font-medium">Giờ tính lương</th>
            <th className="px-3 py-2 font-medium">Ghi nhận</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {days.map((r, i) => {
            const c = r.ci
            const p = c ? planOf(c) : null
            return (
              <tr key={i}>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{dayShort(r.d)}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                  {r.plan ? `${r.plan.start}–${r.plan.end}` : p ? `${p.start}–${p.end}` : <span className="text-muted">Ngoài lịch</span>}
                  {r.plan?.cover ? <span className="ml-1 text-xs text-muted">(làm thay)</span> : null}
                </td>
                <td className="px-3 py-2 tabular-nums">{c?.in ?? (r.shift ? r.shift.start_time : "—")}</td>
                <td className="px-3 py-2 tabular-nums">{c ? (c.out ?? "—") : r.shift ? r.shift.end_time : "—"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.shift ? hoursFmt(staffShiftHours(r.shift.start_time, r.shift.end_time)) : "—"}</td>
                <td className="px-3 py-2">
                  <span className="flex flex-wrap gap-1">
                    {r.absent ? <Badge tone="danger">Không check in</Badge> : null}
                    {r.forgot ? <Badge tone="danger">Quên check out</Badge> : null}
                    {c?.late ? <Badge tone="warning">Trễ {c.late} phút</Badge> : null}
                    {c?.early_min ? <Badge tone={c.early?.status === "ok" ? "neutral" : "danger"}>Về sớm {mins(c.early_min)}{c.early?.status === "ok" ? " · đã duyệt" : " · chưa duyệt"}</Badge> : null}
                    {c?.over ? <Badge tone="success">Ở thêm {mins(c.over)}</Badge> : null}
                    {r.shift && !c ? <Badge>Nhập tay</Badge> : null}
                    {c && !r.absent && !r.forgot && !c.late && !c.early_min && !c.over && c.out ? <span className="text-xs text-muted">Đúng giờ</span> : null}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function StaffReport({ a, b, label }: { a: string; b: string; label: string }) {
  const m = useM()
  const rows = staffSummary(m, a, b)
  const num = (n: number, tone?: "danger" | "success" | "warning") =>
    n ? <span className={cn("font-medium", tone === "danger" ? "text-[var(--error-strong)]" : tone === "success" ? "text-[var(--success)]" : tone === "warning" ? "text-[var(--warning)]" : "")}>{n}</span> : <span className="text-muted">0</span>
  return (
    <Card id="nhan-vien">
      <CardHeader
        icon={IdCard}
        title={`Nhân viên — ${label}`}
        description="Theo lịch làm (tính từ ngày lập lịch) và giờ check in / check out. Ở lại thêm tính riêng, không cộng vào lương, để xét thưởng. Bấm một nhân viên để xem từng ngày."
      />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(r) => r.s.id}
        detail={(r) => <StaffDays days={r.days} />}
        detailLabel="Xem từng ngày"
        empty="Chưa có nhân viên."
        cols={[
          { key: "n", head: "Nhân viên", cell: (r) => <span className="flex items-center gap-2.5 font-medium whitespace-nowrap"><PersonAvatar name={r.s.name} seed={r.s.id} size={28} />{r.s.name}</span> },
          { key: "p", head: "Ca theo lịch", cell: (r) => r.planned, align: "right" },
          { key: "w", head: "Ca đã làm", cell: (r) => r.worked, align: "right" },
          { key: "h", head: "Giờ tính lương", cell: (r) => hoursFmt(r.hours), align: "right" },
          { key: "l", head: "Đi trễ", cell: (r) => (r.lateN ? <span className="text-[var(--warning)]">{r.lateN} lần · {r.lateMin}p</span> : num(0)), align: "right", className: "whitespace-nowrap" },
          { key: "e", head: "Về sớm", cell: (r) => (r.earlyN ? <span className={r.earlyUnapproved ? "text-[var(--error-strong)]" : ""}>{r.earlyN} lần{r.earlyUnapproved ? ` · ${r.earlyUnapproved} chưa duyệt` : ""}</span> : num(0)), align: "right", className: "whitespace-nowrap" },
          { key: "o", head: "Ở lại thêm", cell: (r) => (r.overMin ? <span className="font-medium text-[var(--success)]">{mins(r.overMin)}</span> : num(0)), align: "right", className: "whitespace-nowrap" },
          { key: "a", head: "Vắng / quên", cell: (r) => (r.absent || r.forgot ? <span className="text-[var(--error-strong)]">{[r.absent ? `${r.absent} vắng` : "", r.forgot ? `${r.forgot} quên ra` : ""].filter(Boolean).join(" · ")}</span> : num(0)), align: "right", className: "hidden lg:table-cell" },
          {
            key: "k",
            head: "KPI tháng",
            cell: (r) =>
              r.kpis.length ? (
                <span className="flex flex-wrap gap-1">
                  {r.kpis.map((k) => (
                    <Badge key={k.kpi.id} tone={k.pct >= 100 ? "success" : k.pct >= 70 ? "primary" : "neutral"}>
                      {kpiMeta(k.kpi.kind).label} {k.pct}%
                    </Badge>
                  ))}
                </span>
              ) : (
                <span className="text-muted">—</span>
              ),
          },
        ]}
        mobile={(r) => (
          <div className="flex items-start gap-3">
            <PersonAvatar name={r.s.name} seed={r.s.id} size={36} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.s.name}</p>
              <p className="text-xs text-muted tabular-nums">
                {r.worked}/{r.planned} ca · {hoursFmt(r.hours)} giờ
              </p>
              <p className="text-xs text-muted tabular-nums">
                Trễ {r.lateN} · về sớm {r.earlyN} · ở thêm {r.overMin ? mins(r.overMin) : "0"}
                {r.absent ? ` · vắng ${r.absent}` : ""}
              </p>
            </div>
          </div>
        )}
      />
    </Card>
  )
}
