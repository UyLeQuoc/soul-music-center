/* Học phí — lập phiếu báo, thu tiền, in phiếu báo / biên lai (gộp được nhiều học viên cùng phụ huynh). */
import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { BellRing, CalendarDays, CheckCheck, FileText, MoreHorizontal, Pencil, Plus, Receipt, Trash2, Undo2 } from "lucide-react"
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
import { Badge, Card, CardHeader, EmptyState, MonthNav, SearchInput, Subject, Table, Td, Th, Toolbar, Tr } from "@/components/common"
import { ConfirmDialog } from "@/components/form-dialog"
import { InvoiceFormDialog, PayFormDialog, QuickPayButton, useMakeRenew } from "@/components/fees/invoice-forms"
import { Segmented } from "@/components/schedule/shared"
import { StudentLink } from "@/components/student-panel"
import { PrintDocDialog } from "@/components/fees/print-doc"
import { useMutations } from "@/lib/data"
import { invoiceKind, live } from "@/lib/domain"
import { byName, matches, money, thisMonth, vMonth, vd, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Invoice } from "@/lib/types"
import { cn } from "@/lib/utils"

function DueCard({ onCreated }: { onCreated: (inv: Invoice) => void }) {
  const m = useM()
  const makeRenew = useMakeRenew()
  const [busy, setBusy] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const owing = new Set(live(m.db.invoices).filter((i) => !i.paid).map((i) => i.student_id))
  const low = m.students
    .filter((s) => !s.status && (m.remaining.get(s.id) ?? 0) <= 1)
    .sort((a, b) => (m.remaining.get(a.id) ?? 0) - (m.remaining.get(b.id) ?? 0) || byName(a, b))
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Sắp hết buổi, cần báo học phí"
        description={low.length ? `${low.length} học viên còn 1 buổi trở xuống.` : undefined}
        className="pb-3"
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
                    <StudentLink id={s.id} name={s.name} className="-my-1 py-1" />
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

function StatusBadge({ i }: { i: Invoice }) {
  return i.paid ? <Badge tone="success">Đã thu {vdShort(i.paid_date)}</Badge> : <Badge tone="warning">Chưa thu</Badge>
}

export default function FeesPage() {
  const m = useM()
  const mut = useMutations()
  const [month, setMonth] = useState(thisMonth())
  const [q, setQ] = useState("")
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Invoice | null>(null)
  const [paying, setPaying] = useState<Invoice | null>(null)
  const [unpaying, setUnpaying] = useState<Invoice | null>(null)
  const [doc, setDoc] = useState<{ ids: string[]; receipt: boolean } | null>(null)
  const [status, setStatus] = useState<"all" | "unpaid" | "paid">("all")
  const [anyMonth, setAnyMonth] = useState(false)
  const [params, setParams] = useSearchParams()

  const all = useMemo(() => live(m.db.invoices), [m.db.invoices])
  const inMonth = useMemo(
    () => all.filter((i) => i.issue_date.slice(0, 7) === month).sort((a, b) => b.issue_date.localeCompare(a.issue_date)),
    [all, month],
  )
  const unpaidAll = useMemo(() => all.filter((i) => !i.paid).sort((a, b) => b.issue_date.localeCompare(a.issue_date)), [all])
  const crossMonth = status === "unpaid" && anyMonth
  const base = crossMonth ? unpaidAll : inMonth.filter((i) => (status === "all" ? true : status === "paid" ? i.paid : !i.paid))

  /* Mở phiếu vừa tạo: chuyển về tháng của phiếu rồi mở phiếu báo để in / gửi QR. */
  const openCreated = (inv: Invoice) => {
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
        <div className={cn(crossMonth && "pointer-events-none opacity-40")} aria-disabled={crossMonth || undefined}>
          <MonthNav value={month} onChange={setMonth} />
        </div>
        <SearchInput value={q} onChange={setQ} placeholder="Tìm học viên…" className="sm:w-64" />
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
        {status === "unpaid" ? (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Switch checked={anyMonth} onCheckedChange={setAnyMonth} />
            Mọi tháng ({unpaidAll.length} phiếu chưa thu)
          </label>
        ) : null}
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
            <span>{crossMonth ? "Mọi tháng" : vMonth(month)}</span>
            <span>
              Đã thu <span className="font-medium text-[var(--success)] tabular-nums">{money(crossMonth ? 0 : paidSum)}</span>
            </span>
            <span>
              Chờ thu <span className="font-medium text-[var(--warning)] tabular-nums">{money(crossMonth ? sum(unpaidAll) : pendingSum)}</span>
            </span>
            <span className="text-xs sm:ml-auto">Tích nhiều phiếu để gộp cho cùng phụ huynh</span>
          </div>
        )}

        {!list.length ? (
          <EmptyState
            icon={base.length || inMonth.length ? FileText : CheckCheck}
            title={
              q && base.length
                ? "Không có phiếu khớp tìm kiếm"
                : status === "unpaid"
                  ? "Không còn phiếu nào chưa thu"
                  : status === "paid"
                    ? "Chưa thu phiếu nào trong tháng"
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
                        <Checkbox aria-label={`Chọn phiếu của ${s?.name ?? ""}`} checked={on} onCheckedChange={(v) => toggle(i.id, !!v)} />
                      </Td>
                      <Td className="whitespace-nowrap tabular-nums">{vd(i.issue_date)}</Td>
                      <Td className="w-full max-w-0 min-w-40">
                        <p className="truncate" title={s?.name}>
                          {s ? <StudentLink id={s.id} name={s.name} className="-my-1 py-1" /> : <span className="font-medium">(đã xoá)</span>}
                        </p>
                        <p className="truncate text-xs text-muted">{s?.parent ? `PH: ${s.parent}` : s?.code || "—"}</p>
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
                    <Checkbox className="mt-0.5" aria-label={`Chọn phiếu của ${s?.name ?? ""}`} checked={sel.has(i.id)} onCheckedChange={(v) => toggle(i.id, !!v)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{s ? <StudentLink id={s.id} name={s.name} className="-my-1 py-1" /> : <span className="font-medium">(đã xoá)</span>}</p>
                      <p className="truncate text-xs text-muted">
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
