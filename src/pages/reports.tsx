/* Báo cáo tháng (vRep + vOv của app cũ): số liệu tháng, xếp hạng chốt HV, GV đi trễ, dạy thay,
   bảng điểm danh tháng, lương giáo viên; xuất Excel 8 sheet. */
import { useMemo, useState } from "react"
import { CalendarRange, CircleAlert, Clock, Download, HandCoins, Receipt, TrendingUp, UserCheck, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, CardHeader, DateNav, MonthNav, StatCard, Td } from "@/components/common"
import { DataTable } from "@/components/reports/data-table"
import { StudentLink } from "@/components/student-panel"
import { MARK_CODE, TEACHER_STATUS_LABEL } from "@/lib/constants"
import { closerRanking, className, effectiveTeacherStatus, monthMatrix, monthReport, overviewStats, subList, type PayRow } from "@/lib/domain"
import { exportExcel } from "@/lib/export-excel"
import { DAYS_SHORT, byName, daysInMonth, hoursFmt, money, parseDate, thisMonth, today, vd, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { MarkStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

const MARK_CELL: Record<MarkStatus, string> = {
  P: "text-foreground",
  L: "font-semibold text-[var(--warning)]",
  A: "bg-[var(--error-bg)] font-semibold text-[var(--error-strong)]",
  B: "font-semibold text-primary",
}

function Stats({ month }: { month: string }) {
  const m = useM()
  const [weekOf, setWeekOf] = useState(today())
  const st = overviewStats(m, month, weekOf)
  const { late } = monthReport(m, month)
  const lateSum = late.reduce((a, x) => a + x.deduct, 0)
  const big = (s: string) => <span className="text-xl sm:text-2xl">{s}</span>
  return (
    <section className="flex flex-col gap-3" aria-label="Số liệu tháng">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <DateNav value={weekOf} onChange={setWeekOf} step={7} todayLabel="Tuần này" label={`Tuần ${vdShort(st.week[0])} – ${vdShort(st.week[1])}`} />
        <span className="text-xs text-muted">Tuần chỉ áp dụng cho ô Lớp học trong tuần; các ô khác theo tháng đang chọn.</span>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Lớp học trong tuần"
          value={`${st.held} / ${st.scheduled}`}
          sub={`đã dạy / theo lịch${st.teacherAbsent ? ` · GV vắng ${st.teacherAbsent}` : ""}`}
          icon={CalendarRange}
        />
        <StatCard label="Lượt đi học" value={st.marks.P + st.marks.B} sub={`${st.presentStudents} học viên · học bù ${st.marks.B}`} tone="success" icon={UserCheck} />
        <StatCard
          label="Lượt nghỉ học"
          value={st.marks.L + st.marks.A}
          sub={`Phép ${st.marks.L} · không phép ${st.marks.A}`}
          tone={st.marks.L + st.marks.A ? "warning" : undefined}
          icon={UserX}
        />
        <StatCard
          label="Đã đóng phí"
          value={st.distinct(st.paid)}
          sub={`${st.paid.length} phiếu · mới ${st.paidNew.length} · gia hạn ${st.paidRenew.length}`}
          tone="success"
          icon={Receipt}
        />
        <StatCard
          label="Nợ học phí"
          value={st.distinct(st.owe)}
          sub={`${money(st.sum(st.owe))} · ${st.owe.length} phiếu`}
          tone={st.owe.length ? "danger" : undefined}
          icon={HandCoins}
        />
        <StatCard
          label="Sắp hết buổi"
          value={st.low.length}
          sub={st.low.length ? st.low.slice(0, 4).map((x) => x.name).join(", ") + (st.low.length > 4 ? "…" : "") : "Không có"}
          tone={st.low.length ? "warning" : undefined}
          icon={CircleAlert}
        />
        <StatCard
          label="Doanh thu tháng"
          value={big(money(st.sum(st.paid)))}
          sub={`Mới ${money(st.sum(st.paidNew))} · Gia hạn ${money(st.sum(st.paidRenew))}`}
          tone="success"
          icon={TrendingUp}
        />
        <StatCard label="GV đi trễ" value={`${late.length} lượt`} sub={`Trừ lương ${money(lateSum)}`} tone={late.length ? "danger" : undefined} icon={Clock} />
      </div>
    </section>
  )
}

function Ranking({ month }: { month: string }) {
  const m = useM()
  const rows = closerRanking(m, month)
  return (
    <Card>
      <CardHeader
        title="Xếp hạng chốt học viên"
        description="Nhân viên và giáo viên, tính từ Tiềm năng “Thành công” và phiếu “Đăng ký mới” có người tư vấn."
      />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(r) => r.name}
        empty="Chưa có ai được ghi là người tư vấn, chốt."
        cols={[
          { key: "i", head: "#", cell: (_, i) => <span className="text-muted tabular-nums">{i + 1}</span>, className: "w-10" },
          { key: "n", head: "Tên", cell: (r, i) => <span className="font-medium">{r.name}{i === 0 && r.month > 0 ? <Badge tone="primary" className="ml-2">Dẫn đầu tháng</Badge> : null}</span> },
          { key: "r", head: "Vai trò", cell: (r) => (r.role ? <Badge>{r.role}</Badge> : <span className="text-muted">—</span>) },
          { key: "m", head: "Chốt tháng này", cell: (r) => <span className="font-semibold">{r.month}</span>, align: "right" },
          { key: "a", head: "Tổng cộng", cell: (r) => r.total, align: "right" },
        ]}
        mobile={(r, i) => (
          <div className="flex items-center gap-3">
            <span className="w-5 shrink-0 text-sm text-muted tabular-nums">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.name}</p>
              <p className="text-xs text-muted">{r.role || "—"} · tổng {r.total}</p>
            </div>
            <span className="text-sm font-semibold tabular-nums">{r.month}</span>
          </div>
        )}
      />
    </Card>
  )
}

function LateList({ month }: { month: string }) {
  const m = useM()
  const { late } = monthReport(m, month)
  return (
    <Card>
      <CardHeader
        title="Giáo viên đi trễ trong tháng"
        description={`Trễ quá ${m.settings.late_grace_min} phút thì trừ = phút trễ × lương/giờ ÷ 60 × ${m.settings.late_penalty_pct}%. Nhập “Giờ GV đến” ở Điểm danh; đổi quy tắc ở Cài đặt.`}
      />
      <DataTable
        className="mt-3"
        rows={late}
        rowKey={(r, i) => `${r.date}-${i}`}
        empty="Tháng này chưa có lượt đi trễ nào."
        cols={[
          { key: "d", head: "Ngày", cell: (r) => vd(r.date), className: "whitespace-nowrap" },
          { key: "t", head: "Giáo viên", cell: (r) => <span className="font-medium">{r.teacher}</span> },
          { key: "c", head: "Lớp", cell: (r) => <span className="line-clamp-1">{r.cls}</span> },
          { key: "f", head: "Giờ học", cell: (r) => r.from, align: "right" },
          { key: "a", head: "Giờ đến", cell: (r) => r.arrival || "—", align: "right" },
          { key: "m", head: "Trễ", cell: (r) => <span className="text-[var(--error-strong)]">{r.minutes} phút</span>, align: "right" },
          { key: "x", head: "Trừ", cell: (r) => <span className="text-[var(--error-strong)]">{r.deduct ? `-${money(r.deduct)}` : "0 đ"}</span>, align: "right" },
        ]}
        mobile={(r) => (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.teacher}</p>
              <p className="truncate text-xs text-muted">
                {vd(r.date)} · {r.cls}
              </p>
            </div>
            <div className="shrink-0 text-right text-xs text-[var(--error-strong)] tabular-nums">
              <p>trễ {r.minutes} phút</p>
              <p>{r.deduct ? `-${money(r.deduct)}` : "0 đ"}</p>
            </div>
          </div>
        )}
      />
    </Card>
  )
}

function SubsInMonth({ month }: { month: string }) {
  const m = useM()
  const rows = subList(m)
    .filter((x) => x.date.startsWith(month))
    .reverse()
  const who = (x: (typeof rows)[number]) =>
    x.off && !x.sub ? <span className="font-medium text-[var(--error-strong)]">Nghỉ, không có GV</span> : <span className="font-medium text-[var(--warning)]">{m.teacher(x.s.teacher_id)?.name ?? "—"}</span>
  return (
    <Card>
      <CardHeader title="GV dạy thay, GV nghỉ trong tháng" description="Lương tính cho GV thực tế đứng lớp; GV nghỉ không có lương buổi đó." />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(x) => `${x.date}|${x.c.id}`}
        empty="Tháng này không có buổi dạy thay hay GV nghỉ."
        cols={[
          { key: "d", head: "Ngày", cell: (x) => `${DAYS_SHORT[parseDate(x.date).getDay()]} ${vd(x.date)}`, className: "whitespace-nowrap" },
          { key: "c", head: "Lớp", cell: (x) => <span className="line-clamp-1">{className(m, x.c)} <span className="text-muted">{x.c.start_time}</span></span> },
          { key: "o", head: "GV theo lịch", cell: (x) => m.teacher(x.c.teacher_id)?.name ?? "—" },
          { key: "n", head: "GV đứng lớp", cell: who },
          { key: "s", head: "Điểm danh GV", cell: (x) => TEACHER_STATUS_LABEL[effectiveTeacherStatus(m, x.date, x.c.id)] },
        ]}
        mobile={(x) => (
          <div className="min-w-0">
            <p className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{className(m, x.c)}</span>
              <span className="shrink-0 text-xs text-muted tabular-nums">{vdShort(x.date)} · {x.c.start_time}</span>
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {m.teacher(x.c.teacher_id)?.name ?? "—"} → {who(x)}
            </p>
          </div>
        )}
      />
    </Card>
  )
}

function Matrix({ month }: { month: string }) {
  const m = useM()
  const dn = daysInMonth(month)
  const days = Array.from({ length: dn }, (_, i) => i + 1)
  const { marks, paidDays } = useMemo(() => monthMatrix(m, month), [m, month])
  const students = useMemo(() => [...m.students].sort(byName), [m.students])
  const t = today()
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Bảng điểm danh tháng"
        description={
          <>
            <b className="font-medium text-foreground">C</b> có mặt · <b className="font-semibold text-[var(--warning)]">P</b> phép ·{" "}
            <b className="font-semibold text-[var(--error-strong)]">K</b> không phép · <b className="font-semibold text-primary">B</b> học bù ·{" "}
            <b className="font-semibold text-[var(--success)]">HP</b> ngày đóng học phí
          </>
        }
      />
      <div className="mt-3 overflow-x-auto border-t border-border">
        <table className="border-collapse text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 h-10 min-w-28 border-r border-b border-border bg-surface px-3 text-left font-medium text-muted sm:pl-5">Học viên</th>
              {days.map((d) => {
                const ds = `${month}-${String(d).padStart(2, "0")}`
                const wd = parseDate(ds).getDay()
                return (
                  <th key={d} className={cn("h-10 w-8 min-w-8 border-b border-border px-0.5 text-center font-medium tabular-nums", ds === t ? "text-primary" : wd === 0 ? "text-[var(--error-strong)]" : "text-muted")}>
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
                  <td className="sticky left-0 z-10 h-8 max-w-28 truncate sm:max-w-44 border-r border-b border-border bg-surface px-3 whitespace-nowrap group-hover:bg-surface-hover sm:pl-5"><StudentLink id={s.id} name={s.name} className="font-normal" /></td>
                  {days.map((d) => {
                    const v = mm?.get(d)
                    const paid = pd?.has(d)
                    return (
                      <td key={d} className={cn("h-8 border-b border-border text-center tabular-nums group-hover:bg-surface-hover", paid ? "bg-[var(--success-bg)] font-semibold text-[var(--success)]" : v ? MARK_CELL[v] : "")}>
                        {paid ? "HP" : v ? MARK_CODE[v] : ""}
                      </td>
                    )
                  })}
                  <td className={cn("sticky right-0 h-8 border-b border-l border-border bg-surface px-3 text-right font-semibold tabular-nums group-hover:bg-surface-hover", rem <= 1 && "text-[var(--error-strong)]")}>{rem}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Pay({ month }: { month: string }) {
  const m = useM()
  const { payRows } = monthReport(m, month)
  const tot = payRows.reduce((a, x) => a + x.pay, 0)
  const ded = payRows.reduce((a, x) => a + x.deduct, 0)
  const lateCell = (x: PayRow) => (x.lateCount ? <span className="text-[var(--error-strong)]">{x.lateCount} lần · {x.lateMin} phút</span> : <span className="text-muted">—</span>)
  return (
    <Card>
      <CardHeader title="Lương giáo viên" description="Giờ dạy × đơn giá riêng từng GV, đã trừ đi trễ. Giờ khác là ca làm ngoài lịch." />
      <DataTable
        className="mt-3"
        rows={payRows}
        rowKey={(x) => x.t.id}
        empty="Chưa có giáo viên."
        cols={[
          { key: "t", head: "Giáo viên", cell: (x) => <span className="font-medium">{x.t.name}</span> },
          { key: "n", head: "Số buổi", cell: (x) => x.sessions, align: "right" },
          { key: "h1", head: "Giờ 1/1", cell: (x) => hoursFmt(x.h1), align: "right" },
          { key: "hg", head: "Giờ nhóm", cell: (x) => hoursFmt(x.hg), align: "right" },
          { key: "hx", head: "Giờ khác", cell: (x) => hoursFmt(x.hx), align: "right" },
          { key: "p", head: "Lương", cell: (x) => money(x.pay), align: "right" },
          { key: "l", head: "Đi trễ", cell: lateCell, align: "right" },
          { key: "d", head: "Trừ", cell: (x) => (x.deduct ? <span className="text-[var(--error-strong)]">-{money(x.deduct)}</span> : <span className="text-muted">0 đ</span>), align: "right" },
          { key: "r", head: "Thực nhận", cell: (x) => <span className="font-semibold">{money(x.pay - x.deduct)}</span>, align: "right" },
        ]}
        foot={
          <tr className="bg-background/60">
            <Td className="font-semibold">Tổng</Td>
            <Td align="right">{payRows.reduce((a, x) => a + x.sessions, 0)}</Td>
            <Td align="right">{hoursFmt(payRows.reduce((a, x) => a + x.h1, 0))}</Td>
            <Td align="right">{hoursFmt(payRows.reduce((a, x) => a + x.hg, 0))}</Td>
            <Td align="right">{hoursFmt(payRows.reduce((a, x) => a + x.hx, 0))}</Td>
            <Td align="right">{money(tot)}</Td>
            <Td />
            <Td align="right" className={ded ? "text-[var(--error-strong)]" : "text-muted"}>
              {ded ? `-${money(ded)}` : "0 đ"}
            </Td>
            <Td align="right" className="font-semibold">
              {money(tot - ded)}
            </Td>
          </tr>
        }
        mobile={(x) => (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{x.t.name}</p>
              <p className="text-xs text-muted tabular-nums">
                {x.sessions} buổi · 1/1 {hoursFmt(x.h1)}h · nhóm {hoursFmt(x.hg)}h{x.hx ? ` · khác ${hoursFmt(x.hx)}h` : ""}
              </p>
              {x.deduct ? <p className="text-xs text-[var(--error-strong)] tabular-nums">Trễ {x.lateCount} lần · trừ {money(x.deduct)}</p> : null}
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{money(x.pay - x.deduct)}</span>
          </div>
        )}
      />
      <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm sm:hidden">
        <span className="font-medium">Tổng thực nhận</span>
        <span className="font-semibold tabular-nums">{money(tot - ded)}</span>
      </div>
    </Card>
  )
}

export default function ReportsPage() {
  const m = useM()
  const [month, setMonth] = useState(thisMonth())
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <MonthNav value={month} onChange={setMonth} />
        <Button
          className="ml-auto"
          isLoading={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await exportExcel(m)
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? null : <Download />} Xuất Excel
        </Button>
      </div>
      <Stats month={month} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <Ranking month={month} />
        <LateList month={month} />
      </div>
      <SubsInMonth month={month} />
      <Matrix month={month} />
      <Pay month={month} />
    </div>
  )
}

