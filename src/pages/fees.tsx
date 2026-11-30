/* Học phí — lập phiếu báo, thu tiền, in phiếu báo / biên lai (gộp được nhiều học viên cùng phụ huynh). */
import { useMemo, useState } from "react"
import { BellRing, CheckCheck, FileText, MoreHorizontal, Pencil, Plus, Receipt, Trash2, Undo2, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge, Card, CardHeader, EmptyState, MonthNav, SearchInput, Subject, Table, Td, Th, Toolbar, Tr } from "@/components/common"
import { ConfirmDialog } from "@/components/form-dialog"
import { InvoiceFormDialog, PayFormDialog, useMakeRenew } from "@/components/fees/invoice-forms"
import { PrintDocDialog } from "@/components/fees/print-doc"
import { useMutations } from "@/lib/data"
import { invoiceKind, live } from "@/lib/domain"
import { byName, matches, money, thisMonth, vMonth, vd, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Invoice } from "@/lib/types"
import { cn } from "@/lib/utils"

function DueCard({ onCreated }: { onCreated: () => void }) {
  const m = useM()
  const makeRenew = useMakeRenew()
  const [busy, setBusy] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const owing = new Set(live(m.db.invoices).filter((i) => !i.paid).map((i) => i.student_id))
  const low = m.students
    .filter((s) => (m.remaining.get(s.id) ?? 0) <= 1)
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
                  <p className="truncate text-sm font-medium">{s.name}</p>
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
                        await makeRenew(s.id)
                        onCreated()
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

  const all = useMemo(() => live(m.db.invoices), [m.db.invoices])
  const inMonth = useMemo(
    () => all.filter((i) => i.issue_date.slice(0, 7) === month).sort((a, b) => b.issue_date.localeCompare(a.issue_date)),
    [all, month],
  )
  const list = inMonth.filter((i) => {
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
      {!i.paid ? (
        <Button size="sm" className="hidden @3xl:inline-flex" onClick={() => setPaying(i)}>
          Thu tiền
        </Button>
      ) : null}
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
              <Wallet /> Thu tiền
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
      <DueCard onCreated={() => setMonth(thisMonth())} />

      <Toolbar>
        <MonthNav value={month} onChange={setMonth} />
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
            <span>{vMonth(month)}</span>
            <span>
              Đã thu <span className="font-medium text-[var(--success)] tabular-nums">{money(paidSum)}</span>
            </span>
            <span>
              Chờ thu <span className="font-medium text-[var(--warning)] tabular-nums">{money(pendingSum)}</span>
            </span>
            <span className="text-xs sm:ml-auto">Tích nhiều phiếu để gộp cho cùng phụ huynh</span>
          </div>
        )}

        {!list.length ? (
          <EmptyState
            icon={inMonth.length ? FileText : CheckCheck}
            title={inMonth.length ? "Không có phiếu khớp tìm kiếm" : `Chưa có phiếu nào trong ${vMonth(month).toLowerCase()}`}
            description={inMonth.length ? "Thử gõ ít chữ hơn, không cần dấu." : "Tạo phiếu báo từ danh sách sắp hết buổi ở trên, hoặc tạo phiếu mới."}
            action={
              inMonth.length ? (
                <Button onClick={() => setQ("")}>Xoá tìm kiếm</Button>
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
                        <p className="truncate font-medium" title={s?.name}>
                          {s?.name ?? "(đã xoá)"}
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
                      <p className="truncate text-sm font-medium">{s?.name ?? "(đã xoá)"}</p>
                      <p className="truncate text-xs text-muted">
                        {vd(i.issue_date)} · {invoiceKind(i)} · {i.sessions} buổi
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <StatusBadge i={i} />
                        <span className="ml-auto text-sm font-medium tabular-nums">{money(i.amount)}</span>
                      </div>
                    </div>
                    {actions(i)}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Card>

      <InvoiceFormDialog open={formOpen} onOpenChange={setFormOpen} invoice={editing} />
      <PayFormDialog open={!!paying} onOpenChange={(v) => !v && setPaying(null)} invoice={paying} />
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
      {doc ? <PrintDocDialog open={!!doc} onOpenChange={(v) => !v && setDoc(null)} ids={doc.ids} receipt={doc.receipt} /> : null}
    </div>
  )
}
