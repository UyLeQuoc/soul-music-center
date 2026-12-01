/* Tài chính (vFin của app v8-1) — chỉ quản trị viên. Hai mục: "Tổng quan & lương" (doanh thu, chi phí, lợi nhuận;
   lương GV 50% khi HV chỉ nghỉ không phép, trừ đi trễ; lương NV = giờ × lương/giờ + hoa hồng; QR chuyển lương;
   chi phí khác) và "Báo cáo tài chính" (biểu đồ, kết quả kinh doanh, lưu chuyển tiền, công nợ).
   Chi phí, lương/giờ, hoa hồng, tài khoản nhận lương được khoá ở database (RLS), nhân viên đọc ra rỗng. */
import { useState } from "react"
import { useSearchParams } from "react-router"
import { Banknote, ChevronDown, ChevronRight, Copy, GraduationCap, HandCoins, Landmark, MoreHorizontal, Pencil, PieChart, Plus, ReceiptText, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AnimatedNumber, Badge, Card, CardHeader, EmptyState, SearchInput, StatCard, Td } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, ResultCount, countBy, useUrlFilters } from "@/components/filter-bar"
import { FinanceDrilldown, lineKey, type DrillKey } from "@/components/finance/drilldown"
import { BankCell } from "@/components/finance/payee"
import { PctInput, RateInput } from "@/components/finance/rate-input"
import { FinanceReport } from "@/components/finance/report"
import { Segmented } from "@/components/schedule/shared"
import { ConfirmDialog, FormDialog } from "@/components/form-dialog"
import { PeriodBar, usePeriod } from "@/components/period-bar"
import { DataTable } from "@/components/reports/data-table"
import { useAuth } from "@/lib/auth"
import { EXPENSE_CATS, INCOME_CATS, SALARY_STAFF, SALARY_TEACHER, SUBJECTS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { addMonths, financeReport, live, type PayRowV5 } from "@/lib/domain"
import type { Commission } from "@/lib/types"
import { byName, hoursFmt, matches, money, today, vd, vMonth } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Expense, Income } from "@/lib/types"
import { cn } from "@/lib/utils"
import { PersonAvatar } from "@/components/person-avatar"

const pctOf = (v: number, total: number) => (total ? `${Math.round((v * 100) / total)}%` : "—")

/** Tháng có lương nhập tay ở Chi phí: bảng vẫn hiện số app tính để đối chiếu, báo cáo thì dùng số nhập tay. */
function ManualNote({ months, kind }: { months: string[]; kind: string }) {
  if (!months.length) return null
  return (
    <div className="px-4 pt-3 sm:px-5">
      <p className="rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-bg)] px-3 py-2 text-sm text-pretty">
        {months.map(vMonth).join(", ")} có <b className="font-medium">{kind} nhập tay</b> ở Chi phí nhập tay. Báo cáo dùng số nhập tay, bảng dưới chỉ để đối chiếu.
      </p>
    </div>
  )
}

function TeacherPay({ rows, label, month, manualMonths }: { rows: PayRowV5[]; label: string; month: string; manualMonths: string[] }) {
  const tot = rows.reduce((a, x) => a + x.pay, 0)
  const ded = rows.reduce((a, x) => a + x.deduct, 0)
  const lateCell = (x: PayRowV5) => (x.lateCount ? <span className="text-[var(--error-strong)]">{x.lateCount} lần · {x.lateMin} phút</span> : <span className="text-muted">—</span>)
  return (
    <Card>
      <CardHeader icon={GraduationCap}
        title={`Lương giáo viên — ${label}`}
        description="Giờ dạy × đơn giá riêng từng GV. Buổi chỉ có học viên nghỉ không phép mà GV vẫn đến thì tính 50%. Đã trừ đi trễ; giờ khác là ca làm ngoài lịch."
      />
      <ManualNote months={manualMonths} kind="lương giáo viên" />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(x) => x.t.id}
        empty="Chưa có giáo viên."
        cols={[
          { key: "t", head: "Giáo viên", cell: (x) => <span className="flex items-center gap-2.5 font-medium whitespace-nowrap"><PersonAvatar name={x.t.name} seed={x.t.id} size={28} />{x.t.name}</span> },
          { key: "n", head: "Số buổi", cell: (x) => x.sessions, align: "right" },
          { key: "h1", head: "Giờ 1/1", cell: (x) => hoursFmt(x.h1), align: "right", className: "hidden 2xl:table-cell" },
          { key: "hg", head: "Giờ nhóm", cell: (x) => hoursFmt(x.hg), align: "right", className: "hidden 2xl:table-cell" },
          { key: "hx", head: "Giờ khác", cell: (x) => hoursFmt(x.hx), align: "right", className: "hidden 2xl:table-cell" },
          { key: "hf", head: "Buổi 50%", cell: (x) => (x.halfCount ? <span className="text-[var(--warning)]">{x.halfCount}</span> : 0), align: "right" },
          { key: "p", head: "Lương", cell: (x) => money(x.pay), align: "right" },
          { key: "l", head: "Đi trễ", cell: lateCell, align: "right", className: "hidden 2xl:table-cell" },
          { key: "d", head: "Trừ", cell: (x) => (x.deduct ? <span className="text-[var(--error-strong)]">-{money(x.deduct)}</span> : <span className="text-muted">0 đ</span>), align: "right" },
          { key: "r", head: "Thực nhận", cell: (x) => <span className="font-semibold">{money(x.pay - x.deduct)}</span>, align: "right" },
          { key: "b", head: "Tài khoản / QR", cell: (x) => <BankCell type="teacher" id={x.t.id} name={x.t.name} month={month} />, align: "right" },
        ]}
        foot={
          <tr className="bg-background/60">
            <Td className="font-semibold">Tổng</Td>
            <Td align="right">{rows.reduce((a, x) => a + x.sessions, 0)}</Td>
            <Td align="right" className="hidden 2xl:table-cell">
              {hoursFmt(rows.reduce((a, x) => a + x.h1, 0))}
            </Td>
            <Td align="right" className="hidden 2xl:table-cell">
              {hoursFmt(rows.reduce((a, x) => a + x.hg, 0))}
            </Td>
            <Td align="right" className="hidden 2xl:table-cell">
              {hoursFmt(rows.reduce((a, x) => a + x.hx, 0))}
            </Td>
            <Td align="right">{rows.reduce((a, x) => a + x.halfCount, 0)}</Td>
            <Td align="right">{money(tot)}</Td>
            <Td className="hidden 2xl:table-cell" />
            <Td align="right" className={ded ? "text-[var(--error-strong)]" : "text-muted"}>
              {ded ? `-${money(ded)}` : "0 đ"}
            </Td>
            <Td align="right" className="font-semibold">
              {money(tot - ded)}
            </Td>
            <Td />
          </tr>
        }
        mobile={(x) => (
          <div className="flex items-start gap-3">
            <PersonAvatar name={x.t.name} seed={x.t.id} size={36} className="mt-0.5" />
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
              <BankCell type="teacher" id={x.t.id} name={x.t.name} month={month} className="mt-2" />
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

type StaffRows = ReturnType<typeof financeReport>["staffRows"]

function StaffPay({ rows, label, month, manualMonths }: { rows: StaffRows; label: string; month: string; manualMonths: string[] }) {
  const m = useM()
  const mut = useMutations()
  const missing = rows.filter((r) => !r.rate).length
  const pct = (id: string) => m.db.staffRates.find((x) => x.staff_id === id)
  const sum = (f: (r: StaffRows[number]) => number) => rows.reduce((a, r) => a + f(r), 0)
  const pctInputs = (r: StaffRows[number]) => (
    <div className="flex items-center justify-end gap-1.5">
      <PctInput value={Number(pct(r.s.id)?.commission_new_pct) || 0} label={`% hoa hồng đăng ký mới của ${r.s.name}`} onSave={(v) => void mut.setStaffRate(r.s.id, { commission_new_pct: v }, "Đã lưu % hoa hồng")} className="w-[72px]" />
      <PctInput value={Number(pct(r.s.id)?.commission_renew_pct) || 0} label={`% hoa hồng gia hạn của ${r.s.name}`} onSave={(v) => void mut.setStaffRate(r.s.id, { commission_renew_pct: v }, "Đã lưu % hoa hồng")} className="w-[72px]" />
    </div>
  )
  return (
    <Card>
      <CardHeader icon={Banknote}
        title={`Lương nhân viên — ${label}`}
        description="Lương giờ = giờ làm (theo ca ở mục Nhân viên) × lương/giờ. Hoa hồng tự động = % đặt cho từng người × học phí các phiếu ĐÃ THU do người đó tư vấn (Đăng ký mới / Gia hạn). Sửa lương/giờ, % ngay trong bảng, rời ô là lưu."
      />
      <ManualNote months={manualMonths} kind="lương nhân viên" />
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
          {
            key: "n",
            head: "Nhân viên",
            cell: (r) => (
              <span className="flex items-center gap-2.5">
                <PersonAvatar name={r.s.name} seed={r.s.id} size={28} />
                <span className="flex flex-col">
                  <span className="font-medium whitespace-nowrap">{r.s.name}</span>
                  <span className="text-xs text-muted">{r.s.role}</span>
                </span>
              </span>
            ),
          },
          { key: "h", head: "Số giờ", cell: (r) => hoursFmt(r.hours), align: "right", className: "hidden lg:table-cell" },
          {
            key: "rt",
            head: "Lương/giờ",
            cell: (r) => <RateInput value={r.rate} label={`Lương/giờ của ${r.s.name}`} onSave={(v) => void mut.setStaffRate(r.s.id, v)} className="ml-auto w-28" />,
            align: "right",
          },
          { key: "pc", head: "% HH mới · gia hạn", cell: pctInputs, align: "right" },
          { key: "w", head: "Lương giờ", cell: (r) => money(r.wage), align: "right", className: "hidden 2xl:table-cell" },
          {
            key: "a",
            head: "HH tự động",
            cell: (r) => (
              <span className="flex flex-col items-end">
                {money(r.autoCommission)}
                {r.autoCount ? <span className="text-xs text-muted">{r.autoCount} phiếu</span> : null}
              </span>
            ),
            align: "right",
            className: "hidden xl:table-cell",
          },
          { key: "mc", head: "HH thêm", cell: (r) => money(r.manualCommission), align: "right", className: "hidden 2xl:table-cell" },
          { key: "t", head: "Tổng nhận", cell: (r) => <span className="font-semibold">{money(r.total)}</span>, align: "right" },
          { key: "b", head: "Tài khoản / QR", cell: (r) => <BankCell type="staff" id={r.s.id} name={r.s.name} month={month} />, align: "right" },
        ]}
        foot={
          <tr className="bg-background/60">
            <Td className="font-semibold">Tổng</Td>
            <Td align="right" className="hidden lg:table-cell">
              {hoursFmt(sum((r) => r.hours))}
            </Td>
            <Td />
            <Td />
            <Td align="right" className="hidden 2xl:table-cell">
              {money(sum((r) => r.wage))}
            </Td>
            <Td align="right" className="hidden xl:table-cell">
              {money(sum((r) => r.autoCommission))}
            </Td>
            <Td align="right" className="hidden 2xl:table-cell">
              {money(sum((r) => r.manualCommission))}
            </Td>
            <Td align="right" className="font-semibold">
              {money(sum((r) => r.total))}
            </Td>
            <Td />
          </tr>
        }
        mobile={(r) => (
          <div className="flex flex-col gap-2">
            <div className="flex items-start gap-3">
              <PersonAvatar name={r.s.name} seed={r.s.id} size={36} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.s.name}</p>
                <p className="text-xs text-muted tabular-nums">
                  {r.s.role} · {hoursFmt(r.hours)} giờ · lương giờ {money(r.wage)}
                  {r.commission ? ` · hoa hồng ${money(r.commission)}` : ""}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{money(r.total)}</span>
            </div>
            <div className="flex items-center gap-2">
              <RateInput value={r.rate} label={`Lương/giờ của ${r.s.name}`} onSave={(v) => void mut.setStaffRate(r.s.id, v)} className="w-28" />
              {pctInputs(r)}
            </div>
            <BankCell type="staff" id={r.s.id} name={r.s.name} month={month} className="self-start" />
          </div>
        )}
      />
      <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm sm:hidden">
        <span className="font-medium">Tổng lương nhân viên</span>
        <span className="font-semibold tabular-nums">{money(sum((r) => r.total))}</span>
      </div>
    </Card>
  )
}

/** Hoa hồng / thưởng nhập tay (editComm của app v8-1). */
function ManualCommissions({ label, period }: { label: string; period: ReturnType<typeof usePeriod> }) {
  const m = useM()
  const mut = useMutations()
  const [edit, setEdit] = useState<Commission | "new" | null>(null)
  const staff = live(m.db.staff)
  /* Lọc theo nhân viên (?hhnv=) */
  const cf = useUrlFilters(["hhnv"] as const)
  const hhnv = cf.get("hhnv")
  const inPeriod = live(m.db.commissions)
    .filter((x) => x.commission_date >= period.a && x.commission_date <= period.b)
    .sort((x, y) => y.commission_date.localeCompare(x.commission_date))
  const byStaff = countBy(inPeriod, (x) => x.staff_id)
  const rows = inPeriod.filter((x) => !hhnv || x.staff_id === hhnv)
  const nameOf = (id: string) => m.db.staff.find((s) => s.id === id)?.name ?? "(đã xoá)"
  const defaultDate = today() >= period.a && today() <= period.b ? today() : period.a
  const menu = (x: Commission) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác cho hoa hồng của ${nameOf(x.staff_id)}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => setEdit(x)}>
          <Pencil /> Sửa
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("commissions", x.id, "khoản hoa hồng")}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  return (
    <Card>
      <CardHeader icon={HandCoins} title={`Hoa hồng / thưởng thêm — ${label}`} description="Khoản cộng tay ngoài hoa hồng tự động: thưởng chốt học viên, thưởng tháng…" />
      <div className="flex flex-col gap-2 px-4 pt-3 sm:flex-row sm:items-center sm:px-5">
        {inPeriod.length ? (
          <FilterBar className="sm:flex-1">
            <FilterSelect
              label="Lọc theo nhân viên"
              allLabel="Mọi nhân viên"
              value={hhnv}
              onChange={(v) => cf.set("hhnv", v)}
              className="col-span-2 sm:col-auto sm:w-52"
              options={staff
                .filter((x) => byStaff.has(x.id) || x.id === hhnv)
                .sort(byName)
                .map((x) => ({ value: x.id, label: x.name, count: byStaff.get(x.id) ?? 0 }))}
            />
            <ClearFilters show={cf.active} onClear={cf.clear} />
            <ResultCount show={cf.active} count={rows.length} unit="khoản" className="col-span-2 sm:col-auto" />
          </FilterBar>
        ) : null}
        <Button className="sm:ml-auto" onClick={() => setEdit("new")} disabled={!staff.length} title={staff.length ? undefined : "Thêm nhân viên ở mục Nhân viên trước"}>
          <Plus /> Thêm hoa hồng / thưởng
        </Button>
      </div>
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(x) => x.id}
        empty={cf.active ? "Không có khoản nào khớp bộ lọc." : "Chưa có khoản hoa hồng / thưởng thêm trong kỳ này."}
        cols={[
          { key: "d", head: "Ngày", cell: (x) => vd(x.commission_date), className: "whitespace-nowrap" },
          { key: "s", head: "Nhân viên", cell: (x) => <span className="font-medium">{nameOf(x.staff_id)}</span> },
          { key: "a", head: "Số tiền", cell: (x) => money(x.amount), align: "right" },
          { key: "n", head: "Ghi chú", cell: (x) => (x.note ? <span className="line-clamp-1">{x.note}</span> : <span className="text-muted">—</span>) },
          { key: "x", head: <span className="sr-only">Thao tác</span>, cell: menu, align: "right", className: "w-12" },
        ]}
        mobile={(x) => (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{nameOf(x.staff_id)}</p>
              <p className="truncate text-xs text-muted">
                {vd(x.commission_date)}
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
          title={edit === "new" ? "Thêm hoa hồng / thưởng" : "Sửa hoa hồng / thưởng"}
          initial={
            edit === "new"
              ? { staff_id: staff[0]?.id ?? "", commission_date: defaultDate, amount: 0, note: "" }
              : { staff_id: edit.staff_id, commission_date: edit.commission_date, amount: edit.amount, note: edit.note }
          }
          fields={[
            { key: "staff_id", label: "Nhân viên", type: "select", required: true, half: true, options: staff.map((s) => ({ value: s.id, label: s.name })) },
            { key: "commission_date", label: "Ngày", type: "date", required: true, half: true },
            { key: "amount", label: "Số tiền", type: "money", required: true },
            { key: "note", label: "Ghi chú", placeholder: "VD: chốt học viên Nguyễn A" },
          ]}
          submitLabel={edit === "new" ? "Thêm" : "Lưu"}
          onSubmit={async (v) => {
            if (!Number(v.amount)) return "Nhập số tiền lớn hơn 0"
            await mut.save(
              "commissions",
              {
                ...(edit === "new" ? { meta: {} } : edit),
                staff_id: String(v.staff_id),
                commission_date: String(v.commission_date),
                amount: Number(v.amount) || 0,
                note: String(v.note ?? ""),
              } as Record<string, unknown>,
              edit === "new" ? "Đã thêm hoa hồng / thưởng" : "Đã lưu",
            )
          }}
        />
      ) : null}
    </Card>
  )
}

/** Chi tiết hoa hồng tự động (thu gọn được). */
function CommissionDetails({ details }: { details: ReturnType<typeof financeReport>["commissionDetails"] }) {
  const [open, setOpen] = useState(false)
  if (!details.length) return null
  return (
    <Card>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-center gap-2 px-4 py-4 text-left sm:px-5">
        <span className="flex-1 text-base font-semibold">Chi tiết hoa hồng tự động — {details.length} phiếu</span>
        <ChevronDown className={cn("size-4 text-muted transition-transform duration-200", !open && "-rotate-90")} aria-hidden />
      </button>
      {open ? (
        <DataTable
          className="border-t border-border"
          rows={details}
          rowKey={(x, i) => `${x.date}-${i}`}
          cols={[
            { key: "d", head: "Ngày thu", cell: (x) => vd(x.date), className: "whitespace-nowrap" },
            { key: "s", head: "Nhân viên", cell: (x) => <span className="font-medium">{x.staff}</span> },
            { key: "h", head: "Học viên", cell: (x) => x.student },
            { key: "k", head: "Loại", cell: (x) => x.kind, className: "hidden md:table-cell" },
            { key: "a", head: "Học phí", cell: (x) => money(x.amount), align: "right" },
            { key: "p", head: "%", cell: (x) => `${x.pct}%`, align: "right" },
            { key: "v", head: "Hoa hồng", cell: (x) => <span className="font-semibold">{money(x.value)}</span>, align: "right" },
          ]}
          mobile={(x) => (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {x.staff} <span className="font-normal text-muted">· {x.student}</span>
                </p>
                <p className="text-xs text-muted tabular-nums">
                  {vd(x.date)} · {x.kind} · {money(x.amount)} × {x.pct}%
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{money(x.value)}</span>
            </div>
          )}
        />
      ) : null}
    </Card>
  )
}

function OtherCosts({ rows: periodRows, label, period }: { rows: Expense[]; label: string; period: ReturnType<typeof usePeriod> }) {
  const m = useM()
  const mut = useMutations()
  /* Lọc chi phí khác: ?cpq= (ghi chú, khoản) &cpk= (khoản chi) */
  const ef = useUrlFilters(["cpq", "cpk"] as const)
  const cpq = ef.get("cpq")
  const cpk = ef.get("cpk")
  const catCounts = countBy(periodRows, (x) => x.category)
  const rows = periodRows.filter((x) => (!cpk || x.category === cpk) && matches(cpq, x.note, x.category))
  const filteredSum = rows.reduce((a, x) => a + (Number(x.amount) || 0), 0)
  const [edit, setEdit] = useState<Expense | "new" | null>(null)
  const [copyOpen, setCopyOpen] = useState(false)
  const isMonth = period.p === "m"
  const curMonth = period.d.slice(0, 7)
  const prevMonth = addMonths(period.d, -1).slice(0, 7)
  /* Lương nhập tay mỗi tháng một khác: không sao chép */
  const toCopy = live(m.db.expenses).filter((x) => x.expense_date.startsWith(prevMonth) && x.category !== SALARY_TEACHER && x.category !== SALARY_STAFF)
  const defaultDate = today() >= period.a && today() <= period.b ? today() : period.a
  const menu = (x: Expense) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác cho khoản ${x.category}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => setEdit(x)}>
          <Pencil /> Sửa
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("expenses", x.id, "khoản chi")}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  return (
    <Card>
      <CardHeader icon={ReceiptText}
        title={`Chi phí nhập tay — ${label}`}
        description="Mặt bằng, điện nước, văn phòng, sửa chữa… và lương GV / NV của các tháng chưa điểm danh, chấm ca trên app. Chi phí bài đăng quảng cáo ở mục Marketing tự cộng vào Tài chính."
      />
      <div className="flex flex-col gap-2 px-4 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
        {periodRows.length ? (
          <FilterBar className="sm:flex-1">
            <SearchInput value={cpq} onChange={(v) => ef.set("cpq", v)} placeholder="Tìm ghi chú…" className="col-span-2 sm:w-56 sm:shrink-0" />
            <FilterSelect
              label="Lọc theo khoản chi"
              allLabel="Mọi khoản chi"
              value={cpk}
              onChange={(v) => ef.set("cpk", v)}
              className="col-span-2 sm:col-auto sm:w-48"
              options={[...catCounts.keys()].map((x) => ({ value: x, label: x, count: catCounts.get(x) }))}
            />
            <ClearFilters show={ef.active} onClear={ef.clear} />
            <ResultCount show={ef.active} count={rows.length} unit={`khoản · tổng ${money(filteredSum)}`} className="col-span-2 sm:col-auto" />
          </FilterBar>
        ) : (
          <span className="sm:flex-1" />
        )}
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
        empty={ef.active ? "Không có khoản chi nào khớp bộ lọc." : "Chưa có khoản chi nào trong kỳ này."}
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

/** Khoản thu nhập tay: ngoài phiếu học phí, hoặc học phí của các tháng trước khi dùng app. */
function OtherIncome({ rows, label, period }: { rows: Income[]; label: string; period: ReturnType<typeof usePeriod> }) {
  const mut = useMutations()
  const [edit, setEdit] = useState<Income | "new" | null>(null)
  const defaultDate = today() >= period.a && today() <= period.b ? today() : period.a
  const total = rows.reduce((a, x) => a + (Number(x.amount) || 0), 0)
  const menu = (x: Income) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác cho khoản thu ${x.category}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => setEdit(x)}>
          <Pencil /> Sửa
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("incomes", x.id, "khoản thu")}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  return (
    <Card>
      <CardHeader
        icon={HandCoins}
        title={`Khoản thu nhập tay — ${label}`}
        description="Tiền thu ngoài phiếu học phí (bán nhạc cụ, sự kiện…) hoặc học phí của các tháng trước khi dùng app. Cộng vào doanh thu."
      />
      <div className="flex flex-col gap-2 px-4 pt-3 sm:flex-row sm:items-center sm:px-5">
        <p className="text-sm text-muted sm:flex-1">{rows.length ? `${rows.length} khoản · tổng ${money(total)}` : ""}</p>
        <Button variant="default" onClick={() => setEdit("new")}>
          <Plus /> Thêm khoản thu
        </Button>
      </div>
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(x) => x.id}
        empty="Chưa có khoản thu nhập tay nào trong kỳ này."
        cols={[
          { key: "d", head: "Ngày", cell: (x) => vd(x.income_date), className: "whitespace-nowrap" },
          { key: "c", head: "Loại thu", cell: (x) => <span className="font-medium">{x.category}</span> },
          { key: "s", head: "Môn", cell: (x) => x.subject || <span className="text-muted">—</span> },
          { key: "a", head: "Số tiền", cell: (x) => money(x.amount), align: "right" },
          { key: "n", head: "Ghi chú", cell: (x) => (x.note ? <span className="line-clamp-1">{x.note}</span> : <span className="text-muted">—</span>) },
          { key: "x", head: <span className="sr-only">Thao tác</span>, cell: menu, align: "right", className: "w-12" },
        ]}
        mobile={(x) => (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-pretty">
                {x.category}
                {x.subject ? <span className="font-normal text-muted"> · {x.subject}</span> : null}
              </p>
              <p className="text-xs text-pretty text-muted">
                {vd(x.income_date)}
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
          title={edit === "new" ? "Thêm khoản thu" : "Sửa khoản thu"}
          initial={
            edit === "new"
              ? { income_date: defaultDate, category: INCOME_CATS[0], subject: "", amount: 0, note: "" }
              : { income_date: edit.income_date, category: edit.category, subject: edit.subject, amount: edit.amount, note: edit.note }
          }
          fields={[
            { key: "income_date", label: "Ngày thu", type: "date", required: true, half: true },
            {
              key: "category",
              label: "Loại thu",
              type: "select",
              half: true,
              options: [...new Set([...INCOME_CATS, ...(edit !== "new" ? [edit.category] : [])])].map((c) => ({ value: c, label: c })),
            },
            {
              key: "subject",
              label: "Môn học",
              type: "select",
              half: true,
              allowEmpty: "Không theo môn",
              options: SUBJECTS.filter((x) => x !== "Khác").map((x) => ({ value: x, label: x })),
              hint: "Học phí thì chọn môn để tính vào doanh thu theo môn",
            },
            { key: "amount", label: "Số tiền", type: "money", required: true, half: true },
            { key: "note", label: "Ghi chú", placeholder: "Học phí Piano nhóm tháng 3 (sổ cũ)" },
          ]}
          submitLabel={edit === "new" ? "Thêm khoản thu" : "Lưu"}
          onSubmit={async (v) => {
            if (!Number(v.amount)) return "Nhập số tiền lớn hơn 0"
            await mut.save(
              "incomes",
              {
                ...(edit === "new" ? { meta: {} } : edit),
                income_date: String(v.income_date),
                category: String(v.category),
                subject: String(v.subject ?? ""),
                amount: Number(v.amount) || 0,
                note: String(v.note ?? ""),
              } as Record<string, unknown>,
              edit === "new" ? "Đã thêm khoản thu" : "Đã lưu",
            )
          }}
        />
      ) : null}
    </Card>
  )
}

type FinView = "tong-quan" | "bao-cao"

function Overview({ period }: { period: ReturnType<typeof usePeriod> }) {
  const m = useM()
  const [drill, setDrill] = useState<DrillKey | null>(null)
  const f = financeReport(m, period.a, period.b)
  const margin = f.revenue ? Math.round((f.profit * 100) / f.revenue) : null
  const month = period.b.slice(0, 7)
  return (
    <>
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label={`Tổng kết ${period.label}`}>
        <StatCard label="Doanh thu" value={<AnimatedNumber value={f.revenue} money />} sub={`${period.label} · phiếu đã thu${f.incomeTotal ? ` + thu nhập tay ${money(f.incomeTotal)}` : ""}`} tone="success" icon={TrendingUp} onClick={() => setDrill("rev")} />
        <StatCard
          label="Tổng chi phí"
          value={<AnimatedNumber value={f.cost} money />}
          sub={`GV ${money(f.teacherPay)} · NV ${money(f.staffTotal + f.commissionTotal)} · Khác ${money(f.other)}`}
          tone="danger"
          icon={TrendingDown}
          onClick={() => setDrill("cost")}
        />
        <StatCard
          label="Lợi nhuận"
          value={<AnimatedNumber value={f.profit} money />}
          sub={margin == null ? "Chưa có doanh thu trong kỳ" : `${margin}% doanh thu`}
          tone={f.profit >= 0 ? "success" : "danger"}
          icon={Wallet}
          onClick={() => setDrill("profit")}
        />
      </section>

      <Card>
        <CardHeader icon={PieChart} title={`Chi phí theo khoản — ${period.label}`} description="Bấm một khoản để xem chi tiết." />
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
                <button type="button" onClick={() => setDrill(lineKey(k))} className="flex cursor-pointer items-center gap-2 text-left font-medium hover:underline">
                  <ReceiptText className="size-4 shrink-0 text-muted" aria-hidden />
                  {k}
                  <ChevronRight className="size-3.5 text-muted" aria-hidden />
                </button>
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
            <button type="button" onClick={() => setDrill(lineKey(k))} className="-my-1.5 flex min-h-9 w-full cursor-pointer items-center gap-3 text-left text-sm">
              <span className="min-w-0 flex-1 text-pretty">{k}</span>
              <span className="text-xs text-muted tabular-nums">{pctOf(v, f.cost)}</span>
              <span className="w-28 text-right tabular-nums">{money(v)}</span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </button>
          )}
        />
        <div className={cn("flex items-center justify-between border-t border-border px-4 py-3 text-sm sm:hidden", !f.lines.length && "hidden")}>
          <span className="font-medium">Tổng chi phí</span>
          <span className="font-semibold tabular-nums">{money(f.cost)}</span>
        </div>
      </Card>

      <TeacherPay rows={f.payRows} label={period.label} month={month} manualMonths={f.teacherManualMonths} />
      <StaffPay rows={f.staffRows} label={period.label} month={month} manualMonths={f.staffManualMonths} />
      <ManualCommissions label={period.label} period={period} />
      <CommissionDetails details={f.commissionDetails} />
      <OtherIncome rows={f.incomes} label={period.label} period={period} />
      <OtherCosts rows={f.expenses} label={period.label} period={period} />
      <FinanceDrilldown k={drill} onOpen={setDrill} a={period.a} b={period.b} label={period.label} />
    </>
  )
}

export default function FinancePage() {
  const { isAdmin } = useAuth()
  const period = usePeriod("m")
  const [params, setParams] = useSearchParams()
  const view: FinView = params.get("xem") === "bao-cao" ? "bao-cao" : "tong-quan"
  const setView = (v: FinView) =>
    setParams(
      (p) => {
        if (v === "bao-cao") p.set("xem", v)
        else p.delete("xem")
        return p
      },
      { replace: true },
    )
  if (!isAdmin) return <EmptyState icon={Landmark} title="Chỉ quản trị viên xem được mục Tài chính" />
  return (
    <div className="flex flex-col gap-4">
      <Segmented<FinView>
        label="Mục Tài chính"
        value={view}
        onChange={setView}
        options={[
          { value: "tong-quan", label: "Tổng quan & lương" },
          { value: "bao-cao", label: "Báo cáo tài chính" },
        ]}
      />
      <PeriodBar period={period} />
      {view === "bao-cao" ? <FinanceReport period={period} /> : <Overview period={period} />}
    </div>
  )
}
