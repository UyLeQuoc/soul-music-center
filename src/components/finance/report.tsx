/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Báo cáo tài chính (vFinR của app v8-1): tổng kết kỳ, hai biểu đồ tròn (doanh thu theo môn, cơ cấu chi phí, có %),
   biểu đồ theo tháng của năm, các cơ cấu doanh thu khác,
   báo cáo kết quả kinh doanh so với kỳ trước (bấm dòng xem chi tiết), lưu chuyển tiền, công nợ phải thu. */
import { PlatformIcon } from "@/components/platform-icon"
import { useMemo, useState, type ReactNode } from "react"
import { ArrowLeftRight, BarChart3, ChevronRight, CreditCard, FileBarChart, HandCoins, Megaphone, Music, PieChart, Receipt, TrendingDown, TrendingUp, Users, Wallet, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AnimatedNumber, Card, CardHeader, StatCard, Subject, Td, Th } from "@/components/common"
import { BarList, Donut, GroupedBarsLine, LineChart, SERIES, SERIES_OTHER, type Part } from "@/components/charts/charts"
import type { usePeriod } from "@/components/period-bar"
import { SUBJECTS } from "@/lib/constants"
import { financeReport, invoiceKind, live, periodRange, shiftPeriod, sourceOf, type Period } from "@/lib/domain"
import { money, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { cn } from "@/lib/utils"
import { StudentLink } from "@/components/student-panel"
import { InvoiceStatus, isOverdue } from "@/components/status-badges"
import { FinanceDrilldown, type DrillKey } from "./drilldown"

const pad = (n: number) => String(n).padStart(2, "0")

function ChartCard({ title, description, children, className, icon }: { title: string; description?: string; children: ReactNode; className?: string; icon?: LucideIcon }) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader icon={icon} title={title} description={description} />
      <div className="flex flex-1 flex-col p-4 sm:p-5">{children}</div>
    </Card>
  )
}

/** Thay đổi so với kỳ trước. cost = true: tăng là xấu. */
function Delta({ c, p, cost }: { c: number; p: number; cost?: boolean }) {
  if (!p) return <span className="text-muted">—</span>
  const x = Math.round(((c - p) * 100) / Math.abs(p))
  if (!x) return <span className="text-muted tabular-nums">0%</span>
  const good = x > 0 !== !!cost
  return <span className={cn("font-medium tabular-nums", good ? "text-[var(--success)]" : "text-[var(--error-strong)]")}>{`${x > 0 ? "+" : ""}${x}%`}</span>
}

interface PLRow {
  kind: "section" | "row"
  label: string
  c?: number
  p?: number
  k?: DrillKey
  bold?: boolean
  cost?: boolean
}

export function FinanceReport({ period }: { period: ReturnType<typeof usePeriod> }) {
  const m = useM()
  const [drill, setDrill] = useState<DrillKey | null>(null)
  /* usePeriod có prev (kỳ trước cùng độ dài, đúng cả kỳ Tùy chọn) và year (năm của cuối kỳ); bản cũ thì tự tính. */
  const ext = period as typeof period & { prev?: [string, string, string]; year?: string | number }
  const year = String(ext.year ?? period.b.slice(0, 4))
  const prev: [string, string, string] = ext.prev ?? periodRange(period.p as Period, shiftPeriod(period.p as Period, period.d, -1))

  const data = useMemo(() => {
    const C = financeReport(m, period.a, period.b)
    const [pa, pb, plab] = prev
    const P = financeReport(m, pa, pb)
    const now = new Date()
    const cy = String(now.getFullYear())
    const lastM = year === cy ? now.getMonth() + 1 : year > cy ? 0 : 12
    const months: string[] = []
    const rev: number[] = []
    const cost: number[] = []
    const profit: number[] = []
    const cum: number[] = []
    let run = 0
    for (let i = 1; i <= Math.max(lastM, 1); i++) {
      const f = financeReport(m, `${year}-${pad(i)}-01`, `${year}-${pad(i)}-31`)
      months.push(`T${i}`)
      rev.push(f.revenue)
      cost.push(f.cost)
      profit.push(f.profit)
      run += f.profit
      cum.push(run)
    }
    const receivables = live(m.db.invoices)
      .filter((i) => !i.paid && i.issue_date <= period.b)
      .sort((x, y) => x.issue_date.localeCompare(y.issue_date))
    return { C, P, plab, months, rev, cost, profit, cum, running: year === cy ? lastM - 1 : undefined, receivables }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, period.a, period.b, year, prev[0], prev[1]])
  const { C, P, plab, receivables } = data
  const recTotal = receivables.reduce((x, i) => x + (Number(i.amount) || 0), 0)

  /* Cơ cấu doanh thu */
  const byMethod = new Map<string, number>()
  const bySubject = new Map<string, number>()
  const bySource = new Map<string, number>()
  for (const i of C.paidInvoices) {
    const s = m.student(i.student_id)
    byMethod.set(i.method || "Khác", (byMethod.get(i.method || "Khác") ?? 0) + (Number(i.amount) || 0))
    bySubject.set(s?.subject || "Khác", (bySubject.get(s?.subject || "Khác") ?? 0) + (Number(i.amount) || 0))
    const src = (s && sourceOf(m, s)) || "Chưa rõ"
    bySource.set(src, (bySource.get(src) ?? 0) + (Number(i.amount) || 0))
  }
  /* Khoản thu nhập tay: có môn thì vào đúng môn, không thì vào "Khác" */
  for (const x of C.incomes) {
    const v = Number(x.amount) || 0
    bySubject.set(x.subject || "Khác", (bySubject.get(x.subject || "Khác") ?? 0) + v)
    byMethod.set("Khoản thu nhập tay", (byMethod.get("Khoản thu nhập tay") ?? 0) + v)
  }
  const parts = (mp: Map<string, number>): Part[] => [...mp.entries()].map(([label, value]) => ({ label, value }))
  /* Màu theo thực thể, cố định (không theo thứ hạng): môn theo thứ tự SUBJECTS, chi phí theo nhóm dưới đây. */
  const subjectParts: Part[] = (() => {
    const known = SUBJECTS.filter((x) => x !== "Khác")
    const out: Part[] = []
    let other = 0
    known.forEach((sub, i) => {
      const v = bySubject.get(sub) ?? 0
      if (v && i < SERIES.length) out.push({ label: sub, value: v, color: SERIES[i] })
      else other += v
    })
    for (const [k, v] of bySubject) if (!known.includes(k)) other += v
    if (other) out.push({ label: "Khác", value: other, color: SERIES_OTHER })
    return out
  })()
  const cat = (k: string) => C.byCat.get(k) ?? 0
  const namedCats = ["Mặt bằng", "Điện nước", "Marketing", "Internet / Điện thoại", "Chi tiêu văn phòng"]
  const costParts: Part[] = [
    { label: "Lương giáo viên", value: C.teacherPay, color: SERIES[0] },
    { label: "Lương nhân viên (gồm hoa hồng)", value: C.staffTotal + C.commissionTotal, color: SERIES[1] },
    { label: "Mặt bằng", value: cat("Mặt bằng"), color: SERIES[2] },
    { label: "Điện nước", value: cat("Điện nước"), color: SERIES[3] },
    { label: "Marketing", value: cat("Marketing") + C.postCost, color: SERIES[4] },
    { label: "Internet / Điện thoại", value: cat("Internet / Điện thoại"), color: SERIES[5] },
    { label: "Chi tiêu văn phòng", value: cat("Chi tiêu văn phòng"), color: SERIES[6] },
    { label: "Khác", value: [...C.byCat.entries()].filter(([k]) => !namedCats.includes(k)).reduce((a, [, v]) => a + v, 0), color: SERIES_OTHER },
  ]
  const people: Part[] = [
    ...C.payRows.map((r) => ({ label: `${r.t.name} (GV)`, value: r.pay - r.deduct })),
    ...C.staffRows.map((r) => ({ label: `${r.s.name} (NV)`, value: r.total })),
  ]
  const pieOrBars = (items: Part[], total: string) =>
    items.filter((x) => x.value > 0).length <= 4 ? <Donut items={items} totalLabel={total} /> : <BarList items={items} />

  /* Báo cáo kết quả kinh doanh */
  const cats = [...new Set([...C.byCat.keys(), ...P.byCat.keys()])].filter((k) => (C.byCat.get(k) ?? 0) || (P.byCat.get(k) ?? 0))
  const pl: PLRow[] = [
    { kind: "section", label: "I. Doanh thu" },
    { kind: "row", label: "Học phí đăng ký mới", c: C.revenueNew, p: P.revenueNew, k: "rnew" },
    { kind: "row", label: "Học phí gia hạn", c: C.revenueRenew, p: P.revenueRenew, k: "rren" },
    ...(C.incomeTotal || P.incomeTotal ? [{ kind: "row", label: "Khoản thu khác (nhập tay)", c: C.incomeTotal, p: P.incomeTotal, k: "inc" } as PLRow] : []),
    { kind: "row", label: "Tổng doanh thu", c: C.revenue, p: P.revenue, k: "rev", bold: true },
    { kind: "section", label: "II. Chi phí" },
    { kind: "row", label: "Lương giáo viên", c: C.teacherPay, p: P.teacherPay, k: "gv", cost: true },
    { kind: "row", label: "Lương nhân viên", c: C.staffTotal, p: P.staffTotal, k: "nv", cost: true },
    { kind: "row", label: "Hoa hồng nhân viên", c: C.commissionTotal, p: P.commissionTotal, k: "hh", cost: true },
    ...cats.map((k): PLRow => ({ kind: "row", label: k, c: C.byCat.get(k) ?? 0, p: P.byCat.get(k) ?? 0, k: `cat:${k}`, cost: true })),
    { kind: "row", label: "Marketing (bài đăng / quảng cáo / sự kiện)", c: C.postCost, p: P.postCost, k: "mk", cost: true },
    { kind: "row", label: "Tổng chi phí", c: C.cost, p: P.cost, k: "cost", bold: true, cost: true },
    { kind: "section", label: "III. Lợi nhuận" },
    { kind: "row", label: "Lợi nhuận", c: C.profit, p: P.profit, k: "profit", bold: true },
  ]
  const margin = (r: number, p: number) => (r ? `${Math.round((p * 100) / r)}%` : "—")
  const hasMonthly = data.rev.some(Boolean) || data.cost.some(Boolean)

  /* Lưu chuyển tiền */
  const cash = parts(byMethod).sort((a, b) => b.value - a.value)

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label={`Tổng kết ${period.label}`}>
        <StatCard label="Doanh thu" value={<AnimatedNumber value={C.revenue} money />} sub={period.label} icon={TrendingUp} onClick={() => setDrill("rev")} />
        <StatCard label="Tổng chi phí" value={<AnimatedNumber value={C.cost} money />} sub={`Kỳ trước ${money(P.cost)}`} icon={TrendingDown} onClick={() => setDrill("cost")} />
        <StatCard
          label="Lợi nhuận"
          value={<AnimatedNumber value={C.profit} money />}
          sub={C.revenue ? `${margin(C.revenue, C.profit)} doanh thu` : "Chưa có doanh thu trong kỳ"}
          tone={C.profit < 0 ? "danger" : undefined}
          icon={Wallet}
          onClick={() => setDrill("profit")}
        />
        <StatCard label="Công nợ phải thu" value={<AnimatedNumber value={recTotal} money />} sub={`${receivables.length} phiếu chưa thu`} tone={recTotal ? "warning" : undefined} icon={HandCoins} />
      </section>

      {/* Kỳ mới bắt đầu (VD đầu tháng) chưa có doanh thu thì biểu đồ trống: chỉ đường sang kỳ trước */}
      {!C.revenue && P.revenue ? (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--warning-border,var(--border))] bg-[var(--warning-bg)] px-4 py-3 text-sm sm:flex-row sm:items-center sm:gap-4">
          <p className="min-w-0 flex-1 text-pretty">
            {period.label} chưa có doanh thu nên các biểu đồ còn trống. {plab} có doanh thu <span className="font-medium tabular-nums">{money(P.revenue)}</span>.
          </p>
          <Button variant="outline" className="shrink-0" onClick={() => period.shift(-1)}>
            Xem {plab}
          </Button>
        </div>
      ) : null}
      {/* Hai biểu đồ tròn: doanh thu chia theo môn, chi phí chia theo khoản (lương GV, NV, mặt bằng…), kèm % từng phần. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard icon={Music} title="Doanh thu theo môn học" description={`${period.label} · % trên tổng doanh thu`}>
          <Donut items={subjectParts} totalLabel="Doanh thu" keepOrder />
        </ChartCard>
        <ChartCard icon={PieChart} title="Cơ cấu chi phí" description={`${period.label} · % trên tổng chi phí`}>
          <Donut items={costParts} totalLabel="Chi phí" keepOrder />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartCard icon={BarChart3} title={`Theo tháng — năm ${year}`} description="Doanh thu, chi phí và lợi nhuận. Rê chuột để xem từng tháng; tháng đang chạy vẽ nhạt." className="xl:col-span-2">
          {hasMonthly ? (
            <GroupedBarsLine
              labels={data.months}
              bars={[
                { name: "Doanh thu", values: data.rev },
                { name: "Chi phí", values: data.cost },
              ]}
              line={{ name: "Lợi nhuận", values: data.profit }}
              running={data.running}
              ariaLabel={`Doanh thu và chi phí từng tháng năm ${year}`}
            />
          ) : (
            <div className="flex min-h-40 flex-col items-center justify-center text-center">
              <p className="text-sm font-medium">Chưa có doanh thu hay chi phí trong năm {year}</p>
              <p className="mt-1 max-w-[45ch] text-sm text-pretty text-muted">Biểu đồ hiện sau phiếu thu tiền đầu tiên, hoặc khi có lương, chi phí phát sinh.</p>
            </div>
          )}
        </ChartCard>
        <ChartCard icon={TrendingUp} title={`Lợi nhuận luỹ kế — năm ${year}`}>
          {hasMonthly && data.months.length > 1 ? (
            <LineChart labels={data.months} values={data.cum} name="Luỹ kế" ariaLabel={`Lợi nhuận luỹ kế năm ${year}, hiện ${money(data.cum[data.cum.length - 1] ?? 0)}`} />
          ) : (
            <div className="flex min-h-40 flex-col justify-center">
              <p className="text-2xl font-semibold tabular-nums">{money(data.cum[data.cum.length - 1] ?? 0)}</p>
              <p className="mt-1 text-sm text-muted">Từ tháng sau sẽ thấy xu hướng.</p>
            </div>
          )}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard icon={CreditCard} title="Doanh thu theo hình thức thu" description={period.label}>
          {pieOrBars(parts(byMethod), "Doanh thu")}
        </ChartCard>
        <ChartCard icon={Receipt} title="Doanh thu theo loại phiếu" description={period.label}>
          <Donut
            items={[
              { label: "Đăng ký mới", value: C.revenueNew },
              { label: "Gia hạn", value: C.revenueRenew },
            ]}
            totalLabel="Doanh thu"
          />
        </ChartCard>
        <ChartCard icon={Megaphone} title="Doanh thu theo nguồn học viên" description={period.label}>
          <BarList items={parts(bySource)} icon={(l) => <PlatformIcon name={l === "Chưa rõ" ? null : l} />} />
        </ChartCard>
        <ChartCard icon={Users} title="Chi phí nhân sự" description={`${period.label} · lương GV đã trừ đi trễ, NV gồm hoa hồng`}>
          <BarList items={people} />
        </ChartCard>
      </div>

      <Card>
        <CardHeader icon={FileBarChart} title="Báo cáo kết quả kinh doanh" description={`${period.label} so với ${plab}. Bấm từng dòng để xem chi tiết.`} />
        <div className="mt-3 hidden overflow-x-auto sm:block">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th>Chỉ tiêu</Th>
                <Th align="right">Kỳ này</Th>
                <Th align="right" className="hidden md:table-cell">
                  % doanh thu
                </Th>
                <Th align="right">Kỳ trước</Th>
                <Th align="right">Thay đổi</Th>
              </tr>
            </thead>
            <tbody>
              {pl.map((r, i) =>
                r.kind === "section" ? (
                  <tr key={r.label}>
                    <td colSpan={5} className="border-b border-border bg-background px-4 py-2 text-xs font-semibold tracking-wide text-muted uppercase sm:px-5">
                      {r.label}
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={`${r.label}-${i}`}
                    className="cursor-pointer transition-colors hover:bg-surface-hover"
                    onClick={() => r.k && setDrill(r.k)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if ((e.key === "Enter" || e.key === " ") && r.k) {
                        e.preventDefault()
                        setDrill(r.k)
                      }
                    }}
                  >
                    <Td className={cn(r.bold ? "font-semibold" : "pl-8 sm:pl-9")}>
                      <span className="inline-flex items-center gap-1">
                        {r.label}
                        <ChevronRight className="size-3.5 text-muted" aria-hidden />
                      </span>
                    </Td>
                    <Td align="right" className={cn(r.bold && "font-semibold", (r.c ?? 0) < 0 && "text-[var(--error-strong)]")}>
                      {money(r.c ?? 0)}
                    </Td>
                    <Td align="right" className="hidden text-muted md:table-cell">
                      {margin(C.revenue, r.c ?? 0)}
                    </Td>
                    <Td align="right" className="text-muted">
                      {money(r.p ?? 0)}
                    </Td>
                    <Td align="right">
                      <Delta c={r.c ?? 0} p={r.p ?? 0} cost={r.cost} />
                    </Td>
                  </tr>
                ),
              )}
              <tr>
                <Td className="font-semibold">Biên lợi nhuận</Td>
                <Td align="right" className="font-semibold">
                  {margin(C.revenue, C.profit)}
                </Td>
                <Td className="hidden md:table-cell" />
                <Td align="right" className="text-muted">
                  {margin(P.revenue, P.profit)}
                </Td>
                <Td />
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="mt-3 divide-y divide-border sm:hidden">
          {pl.map((r, i) =>
            r.kind === "section" ? (
              <li key={r.label} className="bg-background px-4 py-2 text-xs font-semibold tracking-wide text-muted uppercase">
                {r.label}
              </li>
            ) : (
              <li key={`${r.label}-${i}`}>
                <button type="button" onClick={() => r.k && setDrill(r.k)} className="flex w-full cursor-pointer items-start gap-3 px-4 py-2.5 text-left">
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm text-pretty", r.bold && "font-semibold")}>{r.label}</p>
                    <p className="text-xs text-muted tabular-nums">
                      Kỳ trước {money(r.p ?? 0)} · <Delta c={r.c ?? 0} p={r.p ?? 0} cost={r.cost} />
                    </p>
                  </div>
                  <span className={cn("shrink-0 text-sm tabular-nums", r.bold && "font-semibold", (r.c ?? 0) < 0 && "text-[var(--error-strong)]")}>{money(r.c ?? 0)}</span>
                  <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ),
          )}
        </ul>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader icon={ArrowLeftRight} title="Báo cáo lưu chuyển tiền" description={`${period.label} · ước tính theo kỳ`} />
          <ul className="mt-3 divide-y divide-border text-sm">
            {cash.map((x) => (
              <li key={x.label} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                <span className="min-w-0 text-pretty">Thu học phí — {x.label}</span>
                <span className="shrink-0 text-[var(--success)] tabular-nums">+{money(x.value)}</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 px-4 py-2.5 font-medium sm:px-5">
              <span>Tổng tiền thu</span>
              <span className="text-[var(--success)] tabular-nums">{money(C.revenue)}</span>
            </li>
            <li className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
              <span className="min-w-0">
                <span className="font-medium">Tổng tiền chi</span> <span className="text-muted">(lương, hoa hồng, chi phí khác)</span>
              </span>
              <span className="shrink-0 text-[var(--error-strong)] tabular-nums">-{money(C.cost)}</span>
            </li>
            <li className="flex items-center justify-between gap-3 px-4 py-2.5 font-semibold sm:px-5">
              <span>Dòng tiền thuần</span>
              <span className={cn("tabular-nums", C.profit < 0 && "text-[var(--error-strong)]")}>{money(C.profit)}</span>
            </li>
          </ul>
        </Card>
        <Card>
          <CardHeader icon={HandCoins} title="Công nợ phải thu" description="Phiếu đã lập, chưa thu, tính đến hết kỳ" />
          {receivables.length ? (
            <ul className="mt-3 divide-y divide-border">
              {receivables.slice(0, 10).map((i) => {
                const s = m.student(i.student_id)
                return (
                  <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">{s ? <StudentLink id={s.id} name={s.name} className="font-normal" /> : "(đã xoá)"}{isOverdue(i) ? <InvoiceStatus i={i} /> : null}</p>
                      <p className="flex items-center gap-1.5 text-xs text-muted">
                        {vd(i.issue_date)} · {invoiceKind(i)}
                        {s ? (
                          <>
                            {" "}
                            · <Subject name={s.subject} />
                          </>
                        ) : null}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm tabular-nums">{money(i.amount)}</span>
                  </li>
                )
              })}
              <li className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold sm:px-5">
                <span>
                  Tổng {receivables.length} phiếu{receivables.length > 10 ? " (hiện 10 phiếu cũ nhất)" : ""}
                </span>
                <span className="tabular-nums">{money(recTotal)}</span>
              </li>
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-muted sm:px-5">Không có phiếu nào chưa thu.</p>
          )}
        </Card>
      </div>

      <FinanceDrilldown k={drill} onOpen={setDrill} a={period.a} b={period.b} label={period.label} />
    </div>
  )
}

