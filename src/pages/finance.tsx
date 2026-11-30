/* Tài chính (vFin của app v5) — chỉ quản trị viên. Doanh thu, chi phí, lợi nhuận theo kỳ; lương GV (50% khi HV
   nghỉ không phép, trừ đi trễ); lương nhân viên = giờ làm × lương/giờ; chi phí khác. Dữ liệu chi phí và lương/giờ
   nhân viên được khoá ở database (RLS), nhân viên đọc ra rỗng. */
import { useState } from "react"
import { Copy, Landmark, MoreHorizontal, Pencil, Plus, ReceiptText, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Badge, Card, CardHeader, EmptyState, StatCard, Td } from "@/components/common"
import { RateInput } from "@/components/finance/rate-input"
import { ConfirmDialog, FormDialog } from "@/components/form-dialog"
import { PeriodBar, usePeriod } from "@/components/period-bar"
import { DataTable } from "@/components/reports/data-table"
import { useAuth } from "@/lib/auth"
import { EXPENSE_CATS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { addMonths, financeReport, live, type PayRowV5 } from "@/lib/domain"
import { hoursFmt, money, today, vd, vMonth } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Expense } from "@/lib/types"
import { cn } from "@/lib/utils"

const pctOf = (v: number, total: number) => (total ? `${Math.round((v * 100) / total)}%` : "—")

function TeacherPay({ rows, label }: { rows: PayRowV5[]; label: string }) {
  const tot = rows.reduce((a, x) => a + x.pay, 0)
  const ded = rows.reduce((a, x) => a + x.deduct, 0)
  const lateCell = (x: PayRowV5) => (x.lateCount ? <span className="text-[var(--error-strong)]">{x.lateCount} lần · {x.lateMin} phút</span> : <span className="text-muted">—</span>)
  return (
    <Card>
      <CardHeader
        title={`Lương giáo viên — ${label}`}
        description="Giờ dạy × đơn giá riêng từng GV. Buổi chỉ có học viên nghỉ không phép mà GV vẫn đến thì tính 50%. Đã trừ đi trễ; giờ khác là ca làm ngoài lịch."
      />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(x) => x.t.id}
        empty="Chưa có giáo viên."
        cols={[
          { key: "t", head: "Giáo viên", cell: (x) => <span className="font-medium whitespace-nowrap">{x.t.name}</span> },
          { key: "n", head: "Số buổi", cell: (x) => x.sessions, align: "right" },
          { key: "h1", head: "Giờ 1/1", cell: (x) => hoursFmt(x.h1), align: "right", className: "hidden md:table-cell" },
          { key: "hg", head: "Giờ nhóm", cell: (x) => hoursFmt(x.hg), align: "right", className: "hidden md:table-cell" },
          { key: "hx", head: "Giờ khác", cell: (x) => hoursFmt(x.hx), align: "right", className: "hidden lg:table-cell" },
          { key: "hf", head: "Buổi 50%", cell: (x) => (x.halfCount ? <span className="text-[var(--warning)]">{x.halfCount}</span> : 0), align: "right" },
          { key: "p", head: "Lương", cell: (x) => money(x.pay), align: "right" },
          { key: "l", head: "Đi trễ", cell: lateCell, align: "right", className: "hidden lg:table-cell" },
          { key: "d", head: "Trừ", cell: (x) => (x.deduct ? <span className="text-[var(--error-strong)]">-{money(x.deduct)}</span> : <span className="text-muted">0 đ</span>), align: "right" },
          { key: "r", head: "Thực nhận", cell: (x) => <span className="font-semibold">{money(x.pay - x.deduct)}</span>, align: "right" },
        ]}
        foot={
          <tr className="bg-background/60">
            <Td className="font-semibold">Tổng</Td>
            <Td align="right">{rows.reduce((a, x) => a + x.sessions, 0)}</Td>
            <Td align="right" className="hidden md:table-cell">
              {hoursFmt(rows.reduce((a, x) => a + x.h1, 0))}
            </Td>
            <Td align="right" className="hidden md:table-cell">
              {hoursFmt(rows.reduce((a, x) => a + x.hg, 0))}
            </Td>
            <Td align="right" className="hidden lg:table-cell">
              {hoursFmt(rows.reduce((a, x) => a + x.hx, 0))}
            </Td>
            <Td align="right">{rows.reduce((a, x) => a + x.halfCount, 0)}</Td>
            <Td align="right">{money(tot)}</Td>
            <Td className="hidden lg:table-cell" />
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
                {x.halfCount ? ` · ${x.halfCount} buổi 50%` : ""}
              </p>
              {x.deduct ? (
                <p className="text-xs text-[var(--error-strong)] tabular-nums">
                  Trễ {x.lateCount} lần · trừ {money(x.deduct)}
                </p>
              ) : null}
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

function StaffPay({ rows, total, label }: { rows: ReturnType<typeof financeReport>["staffRows"]; total: number; label: string }) {
  const mut = useMutations()
  const missing = rows.filter((r) => !r.rate).length
  return (
    <Card>
      <CardHeader
        title={`Lương nhân viên — ${label}`}
        description="Giờ làm (theo ca ở mục Nhân viên) × lương/giờ. Sửa lương/giờ ngay trong bảng, rời ô là lưu."
      />
      {missing ? (
        <div className="px-4 pt-2 sm:px-5">
          <Badge tone="warning">{missing} người chưa đặt lương/giờ</Badge>
        </div>
      ) : null}
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(r) => r.s.id}
        empty="Chưa có nhân viên. Thêm ở mục Nhân viên."
        cols={[
          { key: "n", head: "Nhân viên", cell: (r) => <span className="font-medium">{r.s.name}</span> },
          { key: "r", head: "Chức vụ", cell: (r) => <Badge>{r.s.role}</Badge> },
          { key: "h", head: "Số giờ", cell: (r) => hoursFmt(r.hours), align: "right" },
          {
            key: "rt",
            head: "Lương/giờ",
            cell: (r) => <RateInput value={r.rate} label={`Lương/giờ của ${r.s.name}`} onSave={(v) => void mut.setStaffRate(r.s.id, v)} className="ml-auto w-32" />,
            align: "right",
          },
          { key: "p", head: "Thành tiền", cell: (r) => <span className="font-semibold">{money(r.pay)}</span>, align: "right" },
        ]}
        foot={
          <tr className="bg-background/60">
            <Td className="font-semibold" colSpan={4}>
              Tổng
            </Td>
            <Td align="right" className="font-semibold">
              {money(total)}
            </Td>
          </tr>
        }
        mobile={(r) => (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.s.name}</p>
              <p className="text-xs text-muted tabular-nums">
                {r.s.role} · {hoursFmt(r.hours)} giờ · {money(r.pay)}
              </p>
            </div>
            <RateInput value={r.rate} label={`Lương/giờ của ${r.s.name}`} onSave={(v) => void mut.setStaffRate(r.s.id, v)} className="w-32 shrink-0" />
          </div>
        )}
      />
      <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm sm:hidden">
        <span className="font-medium">Tổng lương nhân viên</span>
        <span className="font-semibold tabular-nums">{money(total)}</span>
      </div>
    </Card>
  )
}

function OtherCosts({ rows, label, period }: { rows: Expense[]; label: string; period: ReturnType<typeof usePeriod> }) {
  const m = useM()
  const mut = useMutations()
  const [edit, setEdit] = useState<Expense | "new" | null>(null)
  const [copyOpen, setCopyOpen] = useState(false)
  const isMonth = period.p === "m"
  const curMonth = period.d.slice(0, 7)
  const prevMonth = addMonths(period.d, -1).slice(0, 7)
  const toCopy = live(m.db.expenses).filter((x) => x.expense_date.startsWith(prevMonth))
  const defaultDate = today() >= period.a && today() <= period.b ? today() : period.a
  const menu = (x: Expense) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Thao tác cho khoản ${x.category}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => setEdit(x)}>
          <Pencil /> Sửa
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("expenses", x.id, "khoản chi")}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  return (
    <Card>
      <CardHeader
        title={`Chi phí khác — ${label}`}
        description="Mặt bằng, điện nước, văn phòng, sửa chữa… Chi phí bài đăng quảng cáo ở mục Marketing tự cộng vào Tài chính."
      />
      <div className="flex flex-col gap-2 px-4 pt-3 sm:flex-row sm:justify-end sm:px-5">
        {isMonth ? (
          <Button onClick={() => setCopyOpen(true)} disabled={!toCopy.length} title={toCopy.length ? undefined : `${vMonth(prevMonth)} chưa có khoản chi nào`}>
            <Copy /> Sao chép tháng trước
          </Button>
        ) : null}
        <Button variant="default" onClick={() => setEdit("new")}>
          <Plus /> Thêm chi phí
        </Button>
      </div>
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(x) => x.id}
        empty="Chưa có khoản chi nào trong kỳ này."
        cols={[
          { key: "d", head: "Ngày", cell: (x) => vd(x.expense_date), className: "whitespace-nowrap" },
          { key: "c", head: "Khoản", cell: (x) => <span className="font-medium">{x.category}</span> },
          { key: "a", head: "Số tiền", cell: (x) => money(x.amount), align: "right" },
          { key: "n", head: "Ghi chú", cell: (x) => (x.note ? <span className="line-clamp-1">{x.note}</span> : <span className="text-muted">—</span>) },
          { key: "x", head: <span className="sr-only">Thao tác</span>, cell: menu, align: "right", className: "w-12" },
        ]}
        mobile={(x) => (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{x.category}</p>
              <p className="truncate text-xs text-muted">
                {vd(x.expense_date)}
                {x.note ? ` · ${x.note}` : ""}
              </p>
            </div>
            <span className="shrink-0 text-sm tabular-nums">{money(x.amount)}</span>
            {menu(x)}
          </div>
        )}
      />
      {edit ? (
        <FormDialog
          open
          onOpenChange={(v) => !v && setEdit(null)}
          title={edit === "new" ? "Thêm chi phí" : "Sửa chi phí"}
          initial={
            edit === "new"
              ? { expense_date: defaultDate, category: "Mặt bằng", amount: 0, note: "" }
              : { expense_date: edit.expense_date, category: edit.category, amount: edit.amount, note: edit.note }
          }
          fields={[
            { key: "expense_date", label: "Ngày", type: "date", required: true, half: true },
            {
              key: "category",
              label: "Khoản chi",
              type: "select",
              half: true,
              options: [...new Set([...EXPENSE_CATS, ...(edit !== "new" ? [edit.category] : [])])].map((c) => ({ value: c, label: c })),
            },
            { key: "amount", label: "Số tiền", type: "money", required: true },
            { key: "note", label: "Ghi chú", placeholder: "Tiền mặt bằng tháng 12" },
          ]}
          submitLabel={edit === "new" ? "Thêm chi phí" : "Lưu"}
          onSubmit={async (v) => {
            if (!Number(v.amount)) return "Nhập số tiền lớn hơn 0"
            await mut.save(
              "expenses",
              {
                ...(edit === "new" ? { meta: {} } : edit),
                expense_date: String(v.expense_date),
                category: String(v.category),
                amount: Number(v.amount) || 0,
                note: String(v.note ?? ""),
              } as Record<string, unknown>,
              edit === "new" ? "Đã thêm khoản chi" : "Đã lưu",
            )
          }}
        />
      ) : null}
      <ConfirmDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        title={`Sao chép ${toCopy.length} khoản chi từ ${vMonth(prevMonth).toLowerCase()}?`}
        description={`Các khoản được thêm vào ${vMonth(curMonth).toLowerCase()} với cùng số tiền và ghi chú (ngày sau 28 lùi về 28). Sửa lại số tiền nếu tháng này khác.`}
        confirmLabel={`Sao chép ${toCopy.length} khoản`}
        onConfirm={async () => {
          for (const x of toCopy) {
            const day = String(Math.min(Number(x.expense_date.slice(8)) || 1, 28)).padStart(2, "0")
            await mut.save("expenses", { expense_date: `${curMonth}-${day}`, category: x.category, amount: x.amount, note: x.note, meta: {} } as Record<string, unknown>)
          }
          toast.success(`Đã sao chép ${toCopy.length} khoản chi sang ${vMonth(curMonth).toLowerCase()}`)
        }}
      />
    </Card>
  )
}

export default function FinancePage() {
  const m = useM()
  const { isAdmin } = useAuth()
  const period = usePeriod("m")
  if (!isAdmin) return <EmptyState icon={Landmark} title="Chỉ quản trị viên xem được mục Tài chính" />
  const f = financeReport(m, period.a, period.b)
  const margin = f.revenue ? Math.round((f.profit * 100) / f.revenue) : null
  return (
    <div className="flex flex-col gap-4">
      <PeriodBar period={period} />
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label={`Tổng kết ${period.label}`}>
        <StatCard label="Doanh thu" value={money(f.revenue)} sub={`${period.label} · phiếu đã thu`} tone="success" icon={TrendingUp} />
        <StatCard
          label="Tổng chi phí"
          value={money(f.cost)}
          sub={`GV ${money(f.teacherPay)} · NV ${money(f.staffTotal)} · Khác ${money(f.other)}`}
          tone="danger"
          icon={TrendingDown}
        />
        <StatCard
          label="Lợi nhuận"
          value={money(f.profit)}
          sub={margin == null ? "Chưa có doanh thu trong kỳ" : `${margin}% doanh thu`}
          tone={f.profit >= 0 ? "success" : "danger"}
          icon={Wallet}
        />
      </section>

      <Card>
        <CardHeader title={`Chi phí theo khoản — ${period.label}`} />
        <DataTable
          className="mt-3"
          rows={f.lines}
          rowKey={([k]) => k}
          empty="Chưa có chi phí nào trong kỳ này."
          cols={[
            {
              key: "k",
              head: "Khoản",
              cell: ([k]) => (
                <span className="flex items-center gap-2 font-medium">
                  <ReceiptText className="size-4 shrink-0 text-muted" aria-hidden />
                  {k}
                </span>
              ),
            },
            { key: "v", head: "Số tiền", cell: ([, v]) => money(v), align: "right" },
            { key: "p", head: "% tổng chi", cell: ([, v]) => <span className="text-muted">{pctOf(v, f.cost)}</span>, align: "right" },
          ]}
          foot={
            <tr className="bg-background/60">
              <Td className="font-semibold">Tổng</Td>
              <Td align="right" className="font-semibold">
                {money(f.cost)}
              </Td>
              <Td />
            </tr>
          }
          mobile={([k, v]) => (
            <div className="flex items-center gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate">{k}</span>
              <span className="text-xs text-muted tabular-nums">{pctOf(v, f.cost)}</span>
              <span className="w-28 text-right tabular-nums">{money(v)}</span>
            </div>
          )}
        />
        <div className={cn("flex items-center justify-between border-t border-border px-4 py-3 text-sm sm:hidden", !f.lines.length && "hidden")}>
          <span className="font-medium">Tổng chi phí</span>
          <span className="font-semibold tabular-nums">{money(f.cost)}</span>
        </div>
      </Card>

      <TeacherPay rows={f.payRows} label={period.label} />
      <StaffPay rows={f.staffRows} total={f.staffTotal} label={period.label} />
      <OtherCosts rows={f.expenses} label={period.label} period={period} />
    </div>
  )
}
