/* Chi tiết tài chính khi bấm một dòng (fdr của app v8-1): panel trượt phải, mỗi khoản tách theo nhóm + danh sách gốc.
   key: rev · rnew · rren · gv · nv · hh · cat:<khoản> · mk · cost · profit */
import type { ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Badge } from "@/components/common"
import { SALARY_STAFF, SALARY_TEACHER } from "@/lib/constants"
import {
  classHours,
  classType,
  className,
  effectiveTeacherStatus,
  financeReport,
  invoiceKind,
  isHalfPay,
  lateDeduction,
  lateMinutes,
  live,
  rate,
  sessionTeacherId,
  sourceOf,
  staffShiftHours,
} from "@/lib/domain"
import { hoursFmt, money, vd, vMonth } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { cn } from "@/lib/utils"

export type DrillKey = string

/** Dòng chi phí trong financeReport.lines → khoá chi tiết */
export const lineKey = (label: string): DrillKey =>
  label === "Lương giáo viên"
    ? "gv"
    : label.startsWith("Lương nhân viên")
      ? "nv"
      : label === "Hoa hồng nhân viên"
        ? "hh"
        : label.startsWith("Marketing")
          ? "mk"
          : `cat:${label}`

const inR = (d: string | null | undefined, a: string, b: string) => !!d && d >= a && d <= b

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-border px-5 py-4">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

/** Bảng tổng theo nhóm, lớn xuống nhỏ, kèm %. */
function SumList({ data, total }: { data: Map<string, number>; total: number }) {
  const rows = [...data.entries()].filter(([, v]) => v).sort((x, y) => y[1] - x[1])
  if (!rows.length) return <p className="text-sm text-muted">Không có khoản nào.</p>
  return (
    <ul className="divide-y divide-border text-sm">
      {rows.map(([k, v]) => (
        <li key={k} className="flex items-center gap-3 py-1.5">
          <span className="min-w-0 flex-1 truncate" title={k}>
            {k}
          </span>
          <span className="shrink-0 tabular-nums">{money(v)}</span>
          <span className="w-10 shrink-0 text-right text-xs text-muted tabular-nums">{total ? `${Math.round((v * 100) / Math.abs(total))}%` : ""}</span>
        </li>
      ))}
    </ul>
  )
}

/** Danh sách gốc: mỗi dòng 2 tầng (tiêu đề + chi tiết), số tiền bên phải. */
function Rows({ rows, empty = "Không có dòng nào." }: { rows: { key: string; title: ReactNode; sub?: ReactNode; amount: number; tone?: "danger" }[]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <li key={r.key} className="flex items-start gap-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{r.title}</p>
            {r.sub ? <p className="truncate text-xs text-muted tabular-nums">{r.sub}</p> : null}
          </div>
          <span className={cn("shrink-0 text-sm font-medium tabular-nums", r.tone === "danger" && "text-[var(--error-strong)]")}>{money(r.amount)}</span>
        </li>
      ))}
    </ul>
  )
}

function LinkRow({ label, value, total, onClick, tone }: { label: string; value: number; total?: number; onClick: () => void; tone?: "success" | "danger" }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-item-hover">
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className={cn("shrink-0 tabular-nums", tone === "success" && "text-[var(--success)]", tone === "danger" && "text-[var(--error-strong)]")}>{money(value)}</span>
        {total ? <span className="w-10 shrink-0 text-right text-xs text-muted tabular-nums">{Math.round((value * 100) / Math.abs(total))}%</span> : null}
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
    </li>
  )
}

const add = (map: Map<string, number>, k: string, v: number) => map.set(k, (map.get(k) ?? 0) + (Number(v) || 0))

export function FinanceDrilldown({ k, onOpen, a, b, label }: { k: DrillKey | null; onOpen: (k: DrillKey | null) => void; a: string; b: string; label: string }) {
  const m = useM()
  if (!k) return <Sheet open={false} onOpenChange={() => onOpen(null)} />
  const C = financeReport(m, a, b)
  let title = ""
  let total = 0
  let body: ReactNode = null

  if (k === "rev" || k === "rnew" || k === "rren") {
    const L = C.paidInvoices.filter((i) => k === "rev" || (k === "rnew") === (i.kind === "new")).sort((x, y) => (y.paid_date ?? "").localeCompare(x.paid_date ?? ""))
    const inc = k === "rev" ? C.incomes : []
    total = L.reduce((x, i) => x + (Number(i.amount) || 0), 0) + inc.reduce((x, i) => x + (Number(i.amount) || 0), 0)
    title = k === "rev" ? "Doanh thu — từng nguồn thu" : k === "rnew" ? "Học phí đăng ký mới" : "Học phí gia hạn"
    const bySubject = new Map<string, number>()
    const byMethod = new Map<string, number>()
    const bySource = new Map<string, number>()
    const byAdvisor = new Map<string, number>()
    const byStudent = new Map<string, number>()
    for (const i of L) {
      const s = m.student(i.student_id)
      add(bySubject, s?.subject || "Khác", i.amount)
      add(byMethod, i.method || "Khác", i.amount)
      add(bySource, (s && sourceOf(m, s)) || "Chưa rõ", i.amount)
      add(byAdvisor, i.advisor || "Chưa ghi", i.amount)
      add(byStudent, s?.name || "(đã xoá)", i.amount)
    }
    for (const x of inc) add(bySubject, x.subject || "Không theo môn", x.amount)
    body = (
      <>
        {k === "rev" ? (
          <Section title="Theo loại phiếu">
            <ul className="-mx-2">
              <LinkRow label="Đăng ký mới" value={C.revenueNew} total={total} onClick={() => onOpen("rnew")} />
              <LinkRow label="Gia hạn" value={C.revenueRenew} total={total} onClick={() => onOpen("rren")} />
              {C.incomeTotal ? <LinkRow label="Khoản thu khác (nhập tay)" value={C.incomeTotal} total={total} onClick={() => onOpen("inc")} /> : null}
            </ul>
          </Section>
        ) : null}
        <Section title="Theo môn học">
          <SumList data={bySubject} total={total} />
        </Section>
        <Section title="Theo hình thức thu">
          <SumList data={byMethod} total={total} />
        </Section>
        <Section title="Theo nguồn học viên">
          <SumList data={bySource} total={total} />
        </Section>
        <Section title="Theo người tư vấn">
          <SumList data={byAdvisor} total={total} />
        </Section>
        <Section title={`Chi tiết ${L.length} phiếu đã thu`}>
          <Rows
            rows={L.map((i) => {
              const s = m.student(i.student_id)
              const disc = `${i.discount_pct ? `-${i.discount_pct}%` : ""}${i.deduction ? ` -${money(i.deduction)}` : ""}`
              return {
                key: i.id,
                title: (
                  <>
                    {s?.name ?? "(đã xoá)"} <span className="text-muted">· {invoiceKind(i)}</span>
                  </>
                ),
                sub: `${vd(i.paid_date)} · ${s?.subject ?? ""} – ${s?.level ?? ""} · ${i.sessions} buổi${i.method ? ` · ${i.method}` : ""}${i.advisor ? ` · ${i.advisor}` : ""}${disc ? ` · giảm ${disc}` : ""}`,
                amount: Number(i.amount) || 0,
              }
            })}
          />
        </Section>
      </>
    )
  } else if (k === "gv") {
    title = "Lương giáo viên"
    total = C.teacherPay
    const rows: { key: string; d: string; title: ReactNode; sub: string; amount: number }[] = []
    /* Tháng có lương GV nhập tay: báo cáo dùng số nhập tay, nên không liệt kê buổi dạy của tháng đó */
    const skipMonth = new Set(C.teacherManualMonths)
    for (const key of m.attendanceKeys) {
      const [d, cid] = key.split("|")
      if (!inR(d, a, b) || skipMonth.has(d.slice(0, 7))) continue
      const c = m.cls(cid)
      const e = effectiveTeacherStatus(m, d, cid)
      if (!c || (e !== "P" && e !== "M")) continue
      const t = m.teacher(sessionTeacherId(m, d, c))
      if (!t) continue
      const ty = classType(c)
      const h = classHours(c)
      const half = isHalfPay(m, d, cid)
      const rt = rate(t, ty) * (half ? 0.5 : 1)
      const ded = lateDeduction(m.settings, lateMinutes(m.session(d, cid), c), t, ty)
      rows.push({
        key,
        d,
        title: (
          <>
            {t.name} <span className="text-muted">· {className(m, c)}</span>
          </>
        ),
        sub: `${vd(d)} · ${ty === "1" ? "1/1" : "Nhóm"}${e === "M" ? " (bù)" : ""}${half ? " · 50%" : ""} · ${hoursFmt(h)}h × ${money(rt)}${ded ? ` · trừ trễ ${money(ded)}` : ""}`,
        amount: h * rt - ded,
      })
    }
    for (const x of live(m.db.extraShifts)) {
      if (!inR(x.shift_date, a, b) || skipMonth.has(x.shift_date.slice(0, 7))) continue
      const t = m.teacher(x.teacher_id)
      if (!t) continue
      const rt = rate(t, x.kind)
      rows.push({ key: x.id, d: x.shift_date, title: <>{t.name} <span className="text-muted">· {x.note || "Ca khác"}</span></>, sub: `${vd(x.shift_date)} · ${x.kind === "1" ? "1/1" : "Nhóm"} · ${hoursFmt(Number(x.hours) || 0)}h × ${money(rt)}`, amount: (Number(x.hours) || 0) * rt })
    }
    const byTeacher = new Map(C.teacherPayRows.map((r) => [r.t.name, r.value]))
    const manual = C.expenses.filter((x) => x.category === SALARY_TEACHER)
    if (manual.length) byTeacher.set("Nhập tay ở Chi phí", C.teacherPayManual)
    const replacedNote = C.teacherManualMonths.length ? (
      <p className="px-1 pb-2 text-sm text-pretty text-muted">
        {C.teacherManualMonths.map(vMonth).join(", ")} có lương nhập tay nên báo cáo dùng số nhập tay
        {C.teacherPayReplaced ? `, không cộng ${money(C.teacherPayReplaced)} app tự tính từ điểm danh` : ""}.
      </p>
    ) : null
    body = (
      <>
        <Section title="Theo giáo viên (thực nhận)">
          <SumList data={byTeacher} total={total} />
        </Section>
        {manual.length ? (
          <Section title="Lương nhập tay ở Chi phí">
            {replacedNote}
            <Rows rows={manual.map((x) => ({ key: x.id, title: vd(x.expense_date), sub: x.note || undefined, amount: x.amount }))} />
          </Section>
        ) : null}
        {rows.length || !manual.length ? (
          <Section title={`Chi tiết ${rows.length} buổi dạy`}>
            <Rows rows={rows.sort((x, y) => y.d.localeCompare(x.d))} />
          </Section>
        ) : null}
      </>
    )
  } else if (k === "nv") {
    title = "Lương nhân viên"
    total = C.staffTotal
    const manual = C.expenses.filter((x) => x.category === SALARY_STAFF)
    const rateOf = new Map(m.db.staffRates.map((r) => [r.staff_id, Number(r.hourly_rate) || 0]))
    const skipStaff = new Set(C.staffManualMonths)
    const shifts = live(m.db.staffShifts)
      .filter((x) => inR(x.shift_date, a, b) && !skipStaff.has(x.shift_date.slice(0, 7)))
      .sort((x, y) => y.shift_date.localeCompare(x.shift_date))
    body = (
      <>
        <Section title="Theo nhân viên">
          <SumList data={new Map([...C.staffWageRows.map((r): [string, number] => [r.s.name, r.value]), ...(manual.length ? [["Nhập tay ở Chi phí", C.staffPayManual] as [string, number]] : [])])} total={total} />
        </Section>
        {manual.length ? (
          <Section title="Lương nhập tay ở Chi phí">
            <p className="px-1 pb-2 text-sm text-pretty text-muted">
              {C.staffManualMonths.map(vMonth).join(", ")} có lương nhập tay nên báo cáo dùng số nhập tay
              {C.staffWageReplaced ? `, không cộng ${money(C.staffWageReplaced)} app tự tính từ ca làm` : ""}. Hoa hồng vẫn tính riêng.
            </p>
            <Rows rows={manual.map((x) => ({ key: x.id, title: vd(x.expense_date), sub: x.note || undefined, amount: x.amount }))} />
          </Section>
        ) : null}
        {shifts.length || !manual.length ? (
        <Section title={`Chi tiết ${shifts.length} ca làm`}>
          <Rows
            rows={shifts.map((x) => {
              const h = staffShiftHours(x.start_time, x.end_time)
              const r = rateOf.get(x.staff_id) ?? 0
              return {
                key: x.id,
                title: m.db.staff.find((s) => s.id === x.staff_id)?.name ?? "(đã xoá)",
                sub: `${vd(x.shift_date)} · ca ${x.shift} ${x.start_time}–${x.end_time} · ${hoursFmt(h)}h × ${r ? money(r) : "chưa đặt lương/giờ"}`,
                amount: h * r,
              }
            })}
          />
        </Section>
        ) : null}
      </>
    )
  } else if (k === "hh") {
    title = "Hoa hồng nhân viên"
    total = C.commissionTotal
    const manual = live(m.db.commissions).filter((x) => inR(x.commission_date, a, b)).sort((x, y) => y.commission_date.localeCompare(x.commission_date))
    body = (
      <>
        <Section title="Theo nhân viên">
          <SumList data={new Map(C.staffRows.map((r) => [r.s.name, r.commission]))} total={total} />
        </Section>
        <Section title="Hoa hồng tự động từ học phí đã thu">
          <Rows
            rows={C.commissionDetails.map((x, i) => ({ key: `${x.date}-${i}`, title: <>{x.staff} <span className="text-muted">· {x.student}</span></>, sub: `${vd(x.date)} · ${x.kind} · ${money(x.amount)} × ${x.pct}%`, amount: x.value }))}
            empty="Chưa có phiếu nào tính hoa hồng. Đặt % hoa hồng ở mục Nhân viên."
          />
        </Section>
        <Section title="Hoa hồng / thưởng thêm thủ công">
          <Rows rows={manual.map((x) => ({ key: x.id, title: m.db.staff.find((s) => s.id === x.staff_id)?.name ?? "(đã xoá)", sub: `${vd(x.commission_date)}${x.note ? ` · ${x.note}` : ""}`, amount: x.amount }))} />
        </Section>
      </>
    )
  } else if (k.startsWith("cat:")) {
    const cat = k.slice(4)
    title = `Chi phí — ${cat}`
    const L = C.expenses.filter((x) => x.category === cat)
    total = L.reduce((x, e) => x + (Number(e.amount) || 0), 0)
    body = (
      <Section title={`${L.length} khoản chi`}>
        <Rows rows={L.map((x) => ({ key: x.id, title: vd(x.expense_date), sub: x.note || undefined, amount: x.amount }))} />
      </Section>
    )
  } else if (k === "inc") {
    title = "Khoản thu khác (nhập tay)"
    total = C.incomeTotal
    const byCat = new Map<string, number>()
    for (const x of C.incomes) add(byCat, x.category || "Khác", x.amount)
    body = (
      <>
        <Section title="Theo loại thu">
          <SumList data={byCat} total={total} />
        </Section>
        <Section title={`${C.incomes.length} khoản thu`}>
          <Rows rows={C.incomes.map((x) => ({ key: x.id, title: <>{x.category}{x.subject ? <span className="text-muted"> · {x.subject}</span> : null}</>, sub: `${vd(x.income_date)}${x.note ? ` · ${x.note}` : ""}`, amount: x.amount }))} />
        </Section>
      </>
    )
  } else if (k === "mk") {
    title = "Chi phí marketing"
    total = C.postCost
    const posts = live(m.db.posts).filter((x) => inR(x.post_date, a, b) && Number(x.cost))
    const events = live(m.db.marketingEvents).filter((x) => inR(x.event_date, a, b) && Number(x.cost))
    body = (
      <>
        <Section title="Theo nhóm">
          <SumList data={new Map([["Quảng cáo / bài đăng", C.marketing.posts], ["Sự kiện / hoạt động", C.marketing.events]])} total={total} />
        </Section>
        <Section title="Bài đăng / quảng cáo có chi phí">
          <Rows rows={posts.map((x) => ({ key: x.id, title: <>{x.platform} <span className="text-muted">· {x.title || x.link || "—"}</span></>, sub: vd(x.post_date), amount: x.cost }))} />
        </Section>
        <Section title="Sự kiện / hoạt động">
          <Rows rows={events.map((x) => ({ key: x.id, title: <>{x.name || x.type} <span className="text-muted">· {x.type}</span></>, sub: `${vd(x.event_date)}${x.place ? ` · ${x.place}` : ""}${x.note ? ` · ${x.note}` : ""}`, amount: x.cost }))} />
        </Section>
      </>
    )
  } else if (k === "cost") {
    title = "Tổng chi phí"
    total = C.cost
    body = (
      <Section title="Bấm từng khoản để xem chi tiết">
        <ul className="-mx-2">
          {C.lines.filter(([, v]) => v).map(([l, v]) => (
            <LinkRow key={l} label={l} value={v} total={total} onClick={() => onOpen(lineKey(l))} />
          ))}
        </ul>
      </Section>
    )
  } else if (k === "profit") {
    title = "Lợi nhuận"
    total = C.profit
    body = (
      <Section title="Doanh thu trừ chi phí">
        <ul className="-mx-2">
          <LinkRow label="Doanh thu" value={C.revenue} onClick={() => onOpen("rev")} tone="success" />
          <LinkRow label="Tổng chi phí" value={-C.cost} onClick={() => onOpen("cost")} tone="danger" />
        </ul>
        <p className="mt-2 flex items-center justify-between border-t border-border pt-2 text-sm font-semibold">
          <span>Lợi nhuận</span>
          <span className={cn("tabular-nums", C.profit < 0 && "text-[var(--error-strong)]")}>{money(C.profit)}</span>
        </p>
      </Section>
    )
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onOpen(null)}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-surface p-0 sm:max-w-lg">
        <SheetHeader className="gap-1 px-5 pt-5 pb-4">
          <SheetTitle className="pr-8 text-base font-semibold">{title}</SheetTitle>
          <SheetDescription asChild>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{label}</Badge>
            </div>
          </SheetDescription>
          <p className={cn("mt-1 text-2xl font-semibold tabular-nums", total < 0 && "text-[var(--error-strong)]")}>{money(total)}</p>
        </SheetHeader>
        {body}
      </SheetContent>
    </Sheet>
  )
}
