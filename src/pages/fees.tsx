/* Học phí — lập phiếu báo, thu tiền, in phiếu báo / biên lai (gộp được nhiều học viên cùng phụ huynh). */
import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { AlarmClock, BellRing, CalendarDays, CheckCheck, FileText, MoreHorizontal, Pencil, Plus, Receipt, Trash2, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge, Card, CardHeader, DateRangePicker, EmptyState, MonthNav, SearchInput, Subject, Table, Td, Th, Toolbar, Tr } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, NoMatch, ResultCount, countBy, useUrlFilters } from "@/components/filter-bar"
import { ConfirmDialog } from "@/components/form-dialog"
import { InvoiceFormDialog, PayFormDialog, QuickPayButton, useLowStudents, useMakeRenew } from "@/components/fees/invoice-forms"
import { BulkRenewAction } from "@/components/fees/bulk-renew"
import { Segmented } from "@/components/schedule/shared"
import { StudentLink } from "@/components/student-panel"
import { PrintDocDialog } from "@/components/fees/print-doc"
import { useMutations } from "@/lib/data"
import { invoiceKind, live } from "@/lib/domain"
import { matches, money, shiftDate, thisMonth, today, vMonth, vd, vdShort, vnCompare } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Invoice } from "@/lib/types"
import { cn } from "@/lib/utils"

function DueCard({ onCreated }: { onCreated: (inv: Invoice) => void }) {
  const m = useM()
  const makeRenew = useMakeRenew()
  const [busy, setBusy] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const owing = new Set(live(m.db.invoices).filter((i) => !i.paid).map((i) => i.student_id))
  const low = useLowStudents()
  return (
    <Card className="overflow-hidden">
      <CardHeader icon={BellRing}
        title="Sắp hết buổi, cần báo học phí"
        description={low.length ? `${low.length} học viên còn 1 buổi trở xuống.` : undefined}
        className="pb-3"
        actions={<BulkRenewAction />}
      />
      {low.length ? (
        <>
        <ul className="-mb-px grid grid-cols-1 border-t border-border lg:grid-cols-2">
          {(all ? low : low.slice(0, 6)).map((s) => {
            const rem = m.remaining.get(s.id) ?? 0
            return (
              <li key={s.id} className="flex min-w-0 items-center gap-3 border-b border-border px-4 py-2.5 sm:px-5 lg:odd:border-r">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    <StudentLink id={s.id} name={s.name} avatar={28} className="-my-1 py-1" />
                  </p>
                  <p className="flex min-w-0 items-center gap-2 text-xs text-muted">
                    <span className="shrink-0 font-medium text-[var(--error-strong)] tabular-nums">còn {rem} buổi</span>
                    <span className="shrink-0">·</span>
                    <Subject name={s.subject} className="min-w-0" />
                  </p>
                </div>
                {owing.has(s.id) ? (
                  <Badge tone="warning">Đã báo, chờ thu</Badge>
                ) : (
                  <Button
                    size="sm"
                    isLoading={busy === s.id}
                    onClick={async () => {
                      setBusy(s.id)
                      try {
                        const inv = await makeRenew(s.id)
                        if (inv) onCreated(inv as unknown as Invoice)
                      } finally {
                        setBusy(null)
                      }
                    }}
                  >
                    <BellRing /> Tạo phiếu báo
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
        {low.length > 6 ? (
          <div className="border-t border-border px-4 py-2 sm:px-5">
            <Button variant="ghost" size="sm" onClick={() => setAll(!all)} aria-expanded={all}>
              {all ? "Thu gọn" : `Xem tất cả ${low.length} học viên`}
            </Button>
          </div>
        ) : null}
        </>
      ) : (
        <p className="px-4 pb-4 text-sm text-muted sm:px-5">Chưa có học viên nào sắp hết buổi.</p>
      )}
    </Card>
  )
}

/** Phiếu chưa thu lập từ hơn 7 ngày trước: nhắc gọi lại. */
const OVERDUE_DAYS = 7
const isOverdue = (i: Invoice) => !i.paid && i.issue_date < shiftDate(today(), -OVERDUE_DAYS)

function StatusBadge({ i }: { i: Invoice }) {
  if (i.paid) return <Badge tone="success">Đã thu {vdShort(i.paid_date)}</Badge>
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone="warning">Chưa thu</Badge>
      {isOverdue(i) ? (
        <Badge tone="danger">
          <AlarmClock className="size-3" aria-hidden /> Quá {OVERDUE_DAYS} ngày
        </Badge>
      ) : null}
    </span>
  )
}

export default function FeesPage() {
  const m = useM()
  const mut = useMutations()
  const [month, setMonth] = useState(thisMonth())
  /* Bộ lọc trên URL: ?q= &loai=new|renew &ht=<hình thức thu> &nguoi=<người lập> &mon=<môn>
     và khoảng ngày lập ?tu=&den= (thay cho tháng; "Xoá lọc" quay về theo tháng). */
  const f = useUrlFilters(["q", "loai", "ht", "nguoi", "mon", "tu", "den"] as const)
  const q = f.get("q")
  const setQ = (v: string) => f.set("q", v)
  const loai = f.get("loai")
  const ht = f.get("ht")
  const nguoi = f.get("nguoi")
  const mon = f.get("mon")
  const isDay = (x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x)
  const rangeOn = isDay(f.get("tu")) && isDay(f.get("den"))
  const tu = rangeOn ? f.get("tu") : ""
  const den = rangeOn ? (f.get("den") >= f.get("tu") ? f.get("den") : f.get("tu")) : ""
  const periodLabel = rangeOn ? (tu === den ? vd(tu) : `${vd(tu)} – ${vd(den)}`) : vMonth(month)
  const detailOn = !!(loai || ht || nguoi || mon)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Invoice | null>(null)
  const [paying, setPaying] = useState<Invoice | null>(null)
  const [unpaying, setUnpaying] = useState<Invoice | null>(null)
  const [doc, setDoc] = useState<{ ids: string[]; receipt: boolean } | null>(null)
  const [status, setStatus] = useState<"all" | "unpaid" | "paid">("all")
  const [anyMonth, setAnyMonth] = useState(false)
  /** Chỉ xem phiếu chưa thu quá 7 ngày (mọi tháng) */
  const [overdue, setOverdue] = useState(false)
  const [params, setParams] = useSearchParams()

  const all = useMemo(() => live(m.db.invoices), [m.db.invoices])
  const detailOk = (i: Invoice) =>
    (!loai || i.kind === loai) &&
    (!ht || (i.method || "") === ht) &&
    (!nguoi || (i.maker || "") === nguoi) &&
    (!mon || m.student(i.student_id)?.subject === mon)
  const periodAll = useMemo(
    () => all.filter((i) => (rangeOn ? i.issue_date >= tu && i.issue_date <= den : i.issue_date.slice(0, 7) === month)),
    [all, rangeOn, tu, den, month],
  )
  const inMonth = periodAll.filter(detailOk).sort((a, b) => b.issue_date.localeCompare(a.issue_date))
  const unpaidAll = all.filter((i) => !i.paid && detailOk(i)).sort((a, b) => b.issue_date.localeCompare(a.issue_date))
  const methodCounts = countBy(periodAll.filter((i) => i.method), (i) => i.method)
  const makerCounts = countBy(periodAll.filter((i) => i.maker), (i) => i.maker)
  const subjectCounts = countBy(periodAll, (i) => m.student(i.student_id)?.subject ?? "")
  const overdueAll = unpaidAll.filter(isOverdue)
  const overdueCount = all.filter(isOverdue).length
  const crossMonth = overdue || (status === "unpaid" && anyMonth)
  const base = overdue ? overdueAll : crossMonth ? unpaidAll : inMonth.filter((i) => (status === "all" ? true : status === "paid" ? i.paid : !i.paid))

  /* Mở phiếu vừa tạo: chuyển về tháng của phiếu rồi mở phiếu báo để in / gửi QR. */
  const openCreated = (inv: Invoice) => {
    if (rangeOn) f.setMany({ tu: null, den: null })
    setMonth(inv.issue_date.slice(0, 7))
    setDoc({ ids: [inv.id], receipt: false })
  }

  /* Link từ nơi khác: ?phieu=<id> mở phiếu, ?tao=1 mở form tạo phiếu. Dùng xong thì gỡ khỏi URL. */
  const phieu = params.get("phieu")
  const tao = params.get("tao")
  useEffect(() => {
    if (!phieu && !tao) return
    if (phieu) {
      const inv = m.db.invoices.find((i) => i.id === phieu)
      if (!inv) {
        toast.error("Không tìm thấy phiếu học phí này")
      } else {
        setMonth(inv.issue_date.slice(0, 7))
        setStatus("all")
        setDoc({ ids: [inv.id], receipt: inv.paid })
      }
    }
    if (tao) {
      setEditing(null)
      setFormOpen(true)
    }
    setParams(
      (p) => {
        p.delete("phieu")
        p.delete("tao")
        // Mở phiếu từ nơi khác: bỏ khoảng ngày / bộ lọc để chắc phiếu hiện trong danh sách.
        if (phieu) for (const k of ["tu", "den", "loai", "ht", "nguoi", "mon", "q"]) p.delete(k)
        return p
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phieu, tao])

  const list = base.filter((i) => {
    const s = m.student(i.student_id)
    return matches(q, s?.name, s?.parent, s?.code, s?.phone, i.maker, i.note)
  })
  const sum = (a: Invoice[]) => a.reduce((x, i) => x + (Number(i.amount) || 0), 0)
  const paidSum = sum(inMonth.filter((i) => i.paid))
  const pendingSum = sum(inMonth.filter((i) => !i.paid))

  const selected = [...sel].filter((id) => all.some((i) => i.id === id))
  const toggle = (id: string, on: boolean) =>
    setSel((s) => {
      const n = new Set(s)
      if (on) n.add(id)
      else n.delete(id)
      return n
    })
  const allOnPage = list.length > 0 && list.every((i) => sel.has(i.id))
  const someOnPage = list.some((i) => sel.has(i.id))
  const merge = (receipt: boolean) => {
    if (!selected.length) return
    if (receipt && selected.some((id) => !all.find((i) => i.id === id)?.paid)) {
      toast.error("Biên lai gộp chỉ dùng cho các phiếu đã thu. Bỏ chọn phiếu chưa thu rồi thử lại.")
      return
    }
    setDoc({ ids: selected, receipt })
  }

  const actions = (i: Invoice) => (
    <div className="flex items-center justify-end gap-1">
      {!i.paid ? <QuickPayButton invoices={[i]} onMore={() => setPaying(i)} className="hidden @3xl:inline-flex" /> : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Thao tác với phiếu">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={() => setDoc({ ids: [i.id], receipt: false })}>
            <FileText /> Xem phiếu báo
          </DropdownMenuItem>
          {i.paid ? (
            <DropdownMenuItem onSelect={() => setDoc({ ids: [i.id], receipt: true })}>
              <Receipt /> Xem biên lai
            </DropdownMenuItem>
          ) : null}
          {i.paid ? (
            <DropdownMenuItem onSelect={() => setUnpaying(i)}>
              <Undo2 /> Huỷ thu tiền
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setPaying(i)}>
              <CalendarDays /> Thu tiền (chọn ngày)
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() => {
              setEditing(i)
              setFormOpen(true)
            }}
          >
            <Pencil /> Sửa phiếu
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("invoices", i.id, "phiếu học phí")}>
            <Trash2 /> Xoá phiếu
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <DueCard onCreated={openCreated} />

      <Toolbar>
        <div className={cn("flex min-w-0 flex-wrap items-center gap-1", crossMonth && "pointer-events-none opacity-40")} aria-disabled={crossMonth || undefined}>
          {rangeOn ? (
            <>
              <DateRangePicker from={tu} to={den} onChange={(a, b) => f.setMany({ tu: a, den: b })} className="min-w-56" />
              <Button variant="ghost" onClick={() => f.setMany({ tu: null, den: null })}>
                Theo tháng
              </Button>
            </>
          ) : (
            <>
              <MonthNav value={month} onChange={setMonth} />
              <Button variant="ghost" onClick={() => f.setMany({ tu: `${month}-01`, den: `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()).padStart(2, "0")}` })}>
                Khoảng ngày
              </Button>
            </>
          )}
        </div>
        <Button
          variant="default"
          className="sm:ml-auto"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          <Plus /> Tạo phiếu học phí
        </Button>
      </Toolbar>

      <FilterBar>
        <SearchInput value={q} onChange={setQ} placeholder="Tìm học viên, PH…" className="col-span-2 sm:w-60 sm:shrink-0" />
        <FilterSelect
          label="Lọc theo loại phiếu"
          allLabel="Mọi loại phiếu"
          value={loai}
          onChange={(v) => f.set("loai", v)}
          options={[
            { value: "new", label: "Đăng ký mới", count: periodAll.filter((i) => i.kind === "new").length },
            { value: "renew", label: "Gia hạn", count: periodAll.filter((i) => i.kind === "renew").length },
          ]}
        />
        <FilterSelect
          label="Lọc theo hình thức thu"
          allLabel="Mọi hình thức thu"
          value={ht}
          onChange={(v) => f.set("ht", v)}
          className="sm:w-44"
          options={[...new Set(["Chuyển khoản", "Tiền mặt", ...methodCounts.keys()])].map((x) => ({ value: x, label: x, count: methodCounts.get(x) ?? 0 }))}
        />
        <FilterSelect
          label="Lọc theo người lập"
          allLabel="Mọi người lập"
          value={nguoi}
          onChange={(v) => f.set("nguoi", v)}
          className="sm:w-44"
          options={[...makerCounts.keys()].sort(vnCompare).map((x) => ({ value: x, label: x, count: makerCounts.get(x) }))}
        />
        <FilterSelect
          label="Lọc theo môn"
          allLabel="Mọi môn"
          value={mon}
          onChange={(v) => f.set("mon", v)}
          options={[...subjectCounts.keys()].filter(Boolean).sort(vnCompare).map((x) => ({ value: x, label: x, count: subjectCounts.get(x) }))}
        />
        <ClearFilters show={f.active} onClear={f.clear} />
      </FilterBar>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Segmented
          label="Lọc theo trạng thái thu"
          value={status}
          onChange={(v) => {
            setStatus(v)
            setSel(new Set())
          }}
          options={[
            { value: "all", label: `Tất cả · ${inMonth.length}` },
            { value: "unpaid", label: `Chưa thu · ${crossMonth ? unpaidAll.length : inMonth.filter((i) => !i.paid).length}` },
            { value: "paid", label: `Đã thu · ${inMonth.filter((i) => i.paid).length}` },
          ]}
        />
        {status === "unpaid" && !overdue ? (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Switch checked={anyMonth} onCheckedChange={setAnyMonth} />
            Mọi tháng ({unpaidAll.length} phiếu chưa thu)
          </label>
        ) : null}
        {overdueCount || overdue ? (
          <button
            type="button"
            aria-pressed={overdue}
            onClick={() => {
              setOverdue(!overdue)
              setSel(new Set())
            }}
            className={cn(
              "flex h-10 w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors",
              overdue ? "border-transparent bg-[var(--error-bg)] font-medium text-[var(--error-strong)]" : "border-border-strong bg-surface text-foreground/80 hover:bg-button-hover",
            )}
          >
            <AlarmClock className="size-4" aria-hidden />
            Chưa thu quá {OVERDUE_DAYS} ngày <span className="tabular-nums">({overdueCount})</span>
          </button>
        ) : null}
        <ResultCount show={!!q || detailOn} count={list.length} unit="phiếu" className="sm:ml-auto" />
      </div>

      <Card className="@container overflow-hidden">
        {selected.length ? (
          <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-border bg-primary-light px-4 py-2 sm:px-5">
            <span className="text-sm font-medium tabular-nums">Đã chọn {selected.length} phiếu</span>
            <Button variant="ghost" size="sm" onClick={() => setSel(new Set())}>
              Bỏ chọn
            </Button>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button size="sm" onClick={() => merge(false)}>
                <FileText /> Gộp phiếu báo
              </Button>
              <Button size="sm" onClick={() => merge(true)}>
                <Receipt /> Gộp biên lai
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-4 py-2 text-sm text-muted sm:px-5">
            <span>{overdue ? `Chưa thu quá ${OVERDUE_DAYS} ngày, mọi tháng` : crossMonth ? "Mọi tháng" : periodLabel}</span>
            <span>
              Đã thu <span className="font-medium text-[var(--success)] tabular-nums">{money(crossMonth ? 0 : paidSum)}</span>
            </span>
            <span>
              Chờ thu <span className="font-medium text-[var(--warning)] tabular-nums">{money(overdue ? sum(overdueAll) : crossMonth ? sum(unpaidAll) : pendingSum)}</span>
            </span>
            <span className="text-xs sm:ml-auto">Tích nhiều phiếu để gộp cho cùng phụ huynh</span>
          </div>
        )}

        {!list.length && (q || detailOn) ? (
          <NoMatch what="phiếu nào" onClear={f.clear} />
        ) : !list.length ? (
          <EmptyState
            icon={base.length || inMonth.length ? FileText : CheckCheck}
            title={
              q && base.length
                ? "Không có phiếu khớp tìm kiếm"
                : status === "unpaid"
                  ? "Không còn phiếu nào chưa thu"
                  : status === "paid"
                    ? "Chưa thu phiếu nào trong tháng"
                    : rangeOn
                      ? `Chưa có phiếu nào lập trong ${periodLabel}`
                      : `Chưa có phiếu nào trong ${vMonth(month).toLowerCase()}`
            }
            description={q && base.length ? "Thử gõ ít chữ hơn, không cần dấu." : status !== "all" ? "Chuyển sang Tất cả để xem mọi phiếu." : "Tạo phiếu báo từ danh sách sắp hết buổi ở trên, hoặc tạo phiếu mới."}
            action={
              q && base.length ? (
                <Button onClick={() => setQ("")}>Xoá tìm kiếm</Button>
              ) : status !== "all" ? (
                <Button onClick={() => setStatus("all")}>Xem tất cả phiếu</Button>
              ) : (
                <Button
                  onClick={() => {
                    setEditing(null)
                    setFormOpen(true)
                  }}
                >
                  <Plus /> Tạo phiếu học phí
                </Button>
              )
            }
          />
        ) : (
          <>
            <Table className="hidden sm:block">
              <thead>
                <tr>
                  <Th className="w-10">
                    <Checkbox
                      aria-label="Chọn tất cả phiếu trong tháng"
                      checked={allOnPage ? true : someOnPage ? "indeterminate" : false}
                      onCheckedChange={(v) =>
                        setSel((s) => {
                          const n = new Set(s)
                          for (const i of list) {
                            if (v) n.add(i.id)
                            else n.delete(i.id)
                          }
                          return n
                        })
                      }
                    />
                  </Th>
                  <Th>Ngày</Th>
                  <Th>Học viên</Th>
                  <Th className="hidden @4xl:table-cell">Môn, trình độ</Th>
                  <Th className="hidden @3xl:table-cell">Loại</Th>
                  <Th align="right">Buổi</Th>
                  <Th align="right">Số tiền</Th>
                  <Th className="hidden @5xl:table-cell">Người lập</Th>
                  <Th>Trạng thái</Th>
                  <Th className="w-12">
                    <span className="sr-only">Thao tác</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {list.map((i) => {
                  const s = m.student(i.student_id)
                  const on = sel.has(i.id)
                  return (
                    <Tr key={i.id} className={cn("cursor-pointer", on && "bg-surface-hover")} onClick={() => toggle(i.id, !on)}>
                      <Td className="w-10" onClick={(e) => e.stopPropagation()}>
                        <Checkbox className="size-6 sm:size-4" aria-label={`Chọn phiếu của ${s?.name ?? ""}`} checked={on} onCheckedChange={(v) => toggle(i.id, !!v)} />
                      </Td>
                      <Td className="whitespace-nowrap tabular-nums">{vd(i.issue_date)}</Td>
                      <Td className="w-full max-w-0 min-w-40">
                        <p className="truncate" title={s?.name}>
                          {s ? <StudentLink id={s.id} name={s.name} avatar={28} className="-my-1 py-1" /> : <span className="font-medium">(đã xoá)</span>}
                        </p>
                        <p className="truncate pl-9 text-xs text-muted">{s?.parent ? `PH: ${s.parent}` : s?.code || "—"}</p>
                      </Td>
                      <Td className="hidden whitespace-nowrap @4xl:table-cell">
                        <Subject name={s?.subject ?? ""} />
                        <span className="block pl-3.5 text-xs text-muted">{s?.level || "—"}</span>
                      </Td>
                      <Td className="hidden whitespace-nowrap @3xl:table-cell">{invoiceKind(i)}</Td>
                      <Td align="right">{i.sessions}</Td>
                      <Td align="right" className="font-medium whitespace-nowrap">
                        {money(i.amount)}
                      </Td>
                      <Td className="hidden whitespace-nowrap text-muted @5xl:table-cell">{i.maker || "Quản lý"}</Td>
                      <Td>
                        <StatusBadge i={i} />
                      </Td>
                      <Td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {actions(i)}
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </Table>

            <ul className="divide-y divide-border sm:hidden">
              {list.map((i) => {
                const s = m.student(i.student_id)
                return (
                  <li key={i.id} className="flex items-start gap-3 px-4 py-3">
                    <Checkbox className="mt-0.5 size-6 sm:size-4" aria-label={`Chọn phiếu của ${s?.name ?? ""}`} checked={sel.has(i.id)} onCheckedChange={(v) => toggle(i.id, !!v)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{s ? <StudentLink id={s.id} name={s.name} avatar={28} className="-my-1 py-1" /> : <span className="font-medium">(đã xoá)</span>}</p>
                      <p className="truncate pl-9 text-xs text-muted">
                        {vd(i.issue_date)} · {invoiceKind(i)} · {i.sessions} buổi
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <StatusBadge i={i} />
                        <span className="ml-auto text-sm font-medium tabular-nums">{money(i.amount)}</span>
                      </div>
                      {!i.paid ? <QuickPayButton invoices={[i]} onMore={() => setPaying(i)} className="mt-2 h-10 w-full" /> : null}
                    </div>
                    {actions(i)}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Card>

      <InvoiceFormDialog open={formOpen} onOpenChange={setFormOpen} invoice={editing} onCreated={openCreated} />
      <PayFormDialog open={!!paying} onOpenChange={(v) => !v && setPaying(null)} invoice={paying} onPaid={() => doc && setDoc({ ...doc, receipt: true })} />
      <ConfirmDialog
        open={!!unpaying}
        onOpenChange={(v) => !v && setUnpaying(null)}
        title="Huỷ thu tiền phiếu này?"
        description={
          unpaying
            ? `Phiếu của ${m.student(unpaying.student_id)?.name ?? ""} (${money(unpaying.amount)}) quay về Chưa thu, ${unpaying.sessions} buổi đã cộng cho học viên sẽ bị trừ lại.`
            : undefined
        }
        confirmLabel="Huỷ thu tiền"
        danger
        onConfirm={async () => {
          if (unpaying) await mut.patch("invoices", unpaying.id, { paid: false }, "Đã huỷ thu tiền")
        }}
      />
      {doc ? <PrintDocDialog open={!!doc} onOpenChange={(v) => !v && setDoc(null)} ids={doc.ids} receipt={doc.receipt} onMorePay={(inv) => setPaying(inv)} /> : null}
    </div>
  )
}
