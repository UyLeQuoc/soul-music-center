/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Bảng điểm danh tháng (bản v5 vMat, chuyển từ Báo cáo sang Điểm danh): học viên đang học hoặc có điểm danh
   trong tháng; mã C · P · K · B, HP là ngày đóng học phí; cột tên và cột Còn ghim khi cuộn ngang. */
import { useMemo } from "react"
import { useSearchParams } from "react-router"
import { Users } from "lucide-react"
import { Card, EmptyState, MonthNav, SearchInput } from "@/components/common"
import { ClearFilters, FilterSelect, countBy, useUrlFilters } from "@/components/filter-bar"
import { StudentLink } from "@/components/student-panel"
import { StudentStatusBadge } from "@/components/students/status"
import { MARK_CODE } from "@/lib/constants"
import { monthMatrix } from "@/lib/domain"
import { DAYS_SHORT, byName, daysInMonth, matches, parseDate, thisMonth, today } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { MarkStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

const MARK_CELL: Record<MarkStatus, string> = {
  P: "text-foreground",
  L: "font-semibold text-[var(--warning)]",
  A: "bg-[var(--error-bg)] font-semibold text-[var(--error-strong)]",
  B: "bg-gold/15 font-semibold text-[#6b4e0f]",
}

export function MonthMatrix() {
  const m = useM()
  const [params, setParams] = useSearchParams()
  const month = /^\d{4}-\d{2}$/.test(params.get("thang") ?? "") ? (params.get("thang") as string) : thisMonth()
  const setMonth = (v: string) => setParams((p) => (p.set("thang", v), p), { replace: true })
  const f = useUrlFilters(["q", "mon"] as const)
  const q = f.get("q")
  const mon = f.get("mon")
  const dn = daysInMonth(month)
  const days = Array.from({ length: dn }, (_, i) => i + 1)
  const { marks, paidDays } = useMemo(() => monthMatrix(m, month), [m, month])
  const base = useMemo(() => m.students.filter((s) => !s.status || marks.has(s.id)), [m.students, marks])
  const subjectCounts = countBy(base, (s) => s.subject)
  const students = useMemo(
    () => base.filter((s) => (!mon || s.subject === mon) && matches(q, s.name, s.code, s.parent)).sort(byName),
    [base, mon, q],
  )
  const t = today()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <MonthNav value={month} onChange={setMonth} />
        <div className="grid grid-cols-2 gap-2 sm:ml-auto sm:flex sm:items-center">
          <SearchInput value={q} onChange={(v) => f.set("q", v)} placeholder="Tìm học viên…" className="col-span-2 sm:w-64" />
          <FilterSelect
            label="Lọc theo môn"
            allLabel="Tất cả môn"
            value={mon}
            onChange={(v) => f.set("mon", v)}
            options={[...subjectCounts.keys()].filter(Boolean).sort().map((x) => ({ value: x, label: x, count: subjectCounts.get(x) }))}
          />
          <ClearFilters show={f.active} onClear={f.clear} />
        </div>
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-xs text-muted sm:px-5">
          <span>
            <b className="font-semibold text-foreground">C</b> có mặt
          </span>
          <span>
            <b className="font-semibold text-[var(--warning)]">P</b> phép
          </span>
          <span>
            <b className="font-semibold text-[var(--error-strong)]">K</b> không phép
          </span>
          <span>
            <b className="font-semibold text-[#6b4e0f]">B</b> học bù
          </span>
          <span>
            <b className="font-semibold text-[var(--success)]">HP</b> ngày đóng học phí
          </span>
          <span className="ml-auto tabular-nums">{students.length} học viên</span>
        </div>
        {students.length ? (
          <div className="overflow-x-auto border-t border-border">
            <table className="border-collapse text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 h-10 min-w-32 border-r border-b border-border bg-surface px-3 text-left font-medium text-muted sm:pl-5">Học viên</th>
                  {days.map((d) => {
                    const ds = `${month}-${String(d).padStart(2, "0")}`
                    const wd = parseDate(ds).getDay()
                    return (
                      <th
                        key={d}
                        className={cn("h-10 w-8 min-w-8 border-b border-border px-0.5 text-center font-medium tabular-nums", ds === t ? "text-primary" : wd === 0 ? "text-[var(--error-strong)]" : "text-muted")}
                      >
                        {d}
                        <span className="block text-[10px] leading-none font-normal">{DAYS_SHORT[wd]}</span>
                      </th>
                    )
                  })}
                  <th className="sticky right-0 h-10 border-b border-l border-border bg-surface px-3 text-right font-medium text-muted">Còn</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => {
                  const mm = marks.get(s.id)
                  const pd = paidDays.get(s.id)
                  const rem = m.remaining.get(s.id) ?? 0
                  return (
                    <tr key={s.id} className="group">
                      <td className="sticky left-0 z-10 h-9 max-w-36 border-r border-b border-border bg-surface px-3 whitespace-nowrap group-hover:bg-surface-hover sm:max-w-56 sm:pl-5">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <StudentLink id={s.id} name={s.name} avatar={22} className="min-w-0 font-normal" />
                          {s.status ? <StudentStatusBadge s={s} className="hidden h-5 px-1.5 text-[10px] sm:inline-flex" /> : null}
                        </span>
                      </td>
                      {days.map((d) => {
                        const v = mm?.get(d)
                        const paid = pd?.has(d)
                        return (
                          <td
                            key={d}
                            className={cn(
                              "h-9 border-b border-border text-center tabular-nums group-hover:bg-surface-hover",
                              paid ? "bg-[var(--success-bg)] font-semibold text-[var(--success)]" : v ? MARK_CELL[v] : "",
                            )}
                          >
                            {paid ? "HP" : v ? MARK_CODE[v] : ""}
                          </td>
                        )
                      })}
                      <td className={cn("sticky right-0 h-9 border-b border-l border-border bg-surface px-3 text-right font-semibold tabular-nums group-hover:bg-surface-hover", rem <= 1 && "text-[var(--error-strong)]")}>
                        {rem}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={Users} title={q ? "Không có học viên khớp tìm kiếm" : "Chưa có học viên nào trong tháng này"} className="border-t border-border" />
        )}
      </Card>
    </div>
  )
}
