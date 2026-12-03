/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Phiếu học phí: tạo phiếu gia hạn nhanh (mkInv), báo hàng loạt (useBulkRenew), form phiếu (editInv), form thu tiền (payInv).
   Dùng chung cho trang Học phí và trang Học viên. */
import { useCallback, useMemo, useState } from "react"
import { Banknote, CalendarDays, Landmark, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { FormDialog } from "@/components/form-dialog"
import { displayName, useAuth } from "@/lib/auth"
import { PAY_METHODS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { calcAmount, live, peopleOptions } from "@/lib/domain"
import { onDutyName } from "@/lib/staff-ops"
import { byName, money, today } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Invoice, Student } from "@/lib/types"

/** Người lập phiếu: máy lễ tân dùng chung một tài khoản nhân viên, nên lấy người đang trong ca (đang check in,
    hoặc có lịch làm lúc này); quản trị viên thì là chính họ. Rơi về tên tài khoản, người lập mặc định, "Quản lý". */
export function useCurrentMaker() {
  const { profile, isAdmin } = useAuth()
  const m = useM()
  const duty = isAdmin ? "" : onDutyName(m)
  return duty || displayName(profile) || m.settings.default_maker || "Quản lý"
}

/** Phiếu "Gia hạn" theo gói của học viên (như nút "Tạo phiếu báo" của app cũ): đúng số buổi, học phí gói, người lập = người đang dùng. */
function renewRow(s: Student, maker: string) {
  const fee = Number(s.package_fee) || 0
  return {
    student_id: s.id,
    issue_date: today(),
    kind: "renew",
    sessions: Number(s.package_sessions) || 8,
    base_fee: fee,
    discount_pct: 0,
    deduction: 0,
    amount: fee,
    paid: false,
    paid_date: null,
    method: "",
    collector: "",
    maker,
    advisor: "",
    note: "",
    meta: {},
  } as Record<string, unknown>
}

/** Học viên cần báo học phí: đang học, còn 1 buổi trở xuống. */
export function useLowStudents() {
  const m = useM()
  return useMemo(
    () =>
      m.students
        .filter((s) => !s.status && (m.remaining.get(s.id) ?? 0) <= 1)
        .sort((a, b) => (m.remaining.get(a.id) ?? 0) - (m.remaining.get(b.id) ?? 0) || byName(a, b)),
    [m],
  )
}

/** Tạo phiếu "Gia hạn" theo gói của học viên (như nút "Tạo phiếu báo" của app cũ). */
export function useMakeRenew() {
  const m = useM()
  const mut = useMutations()
  const maker = useCurrentMaker()
  return useCallback(
    async (studentId: string) => {
      const s = m.student(studentId)
      if (!s) return null
      return mut.save("invoices", renewRow(s, maker), `Đã tạo phiếu báo cho ${s.name}`)
    },
    [m, mut, maker],
  )
}

/**
 * Báo học phí hàng loạt: mọi học viên sắp hết buổi mà chưa có phiếu chờ thu, mỗi người một phiếu "Gia hạn"
 * theo đúng quy tắc của useMakeRenew. run() trả về id các phiếu vừa tạo (để gửi lần lượt).
 */
export function useBulkRenew() {
  const m = useM()
  const mut = useMutations()
  const maker = useCurrentMaker()
  const low = useLowStudents()
  const candidates = useMemo(() => {
    const owing = new Set(live(m.db.invoices).filter((i) => !i.paid).map((i) => i.student_id))
    return low.filter((s) => !owing.has(s.id))
  }, [low, m.db.invoices])
  const run = useCallback(async () => {
    const ids: string[] = []
    for (const s of candidates) {
      const inv = await mut.save("invoices", renewRow(s, maker))
      ids.push(String(inv.id))
    }
    if (ids.length) toast.success(`Đã tạo ${ids.length} phiếu báo`)
    return ids
  }, [candidates, mut, maker])
  return { candidates, run }
}

export function InvoiceFormDialog({ open, onOpenChange, invoice, onCreated }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  invoice?: Invoice | null
  /** Gọi sau khi tạo phiếu mới (không gọi khi sửa) — trang Học phí mở luôn phiếu báo để in. */
  onCreated?: (inv: Invoice) => void
}) {
  const m = useM()
  const mut = useMutations()
  const maker = useCurrentMaker()
  const students = m.students.slice().sort(byName)
  const initial = invoice
    ? { ...invoice }
    : { student_id: "", kind: "new", issue_date: today(), sessions: 0, base_fee: 0, discount_pct: 0, deduction: 0, note: "", maker, advisor: "" }
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={invoice ? "Sửa phiếu học phí" : "Tạo phiếu học phí"}
      initial={initial}
      fields={[
        {
          key: "student_id",
          label: "Học viên",
          type: "search",
          required: true,
          placeholder: "Chọn học viên",
          options: students.map((s) => ({ value: s.id, label: s.name, hint: s.code || s.subject })),
        },
        { key: "kind", label: "Loại phiếu", type: "select", half: true, options: [{ value: "new", label: "Đăng ký mới" }, { value: "renew", label: "Gia hạn" }] },
        { key: "issue_date", label: "Ngày lập", type: "date", half: true, required: true },
        /* Phiếu đã thu: sửa được cả ngày thu. Báo cáo Tài chính tính doanh thu theo ngày thu, còn trang Học phí lọc theo
           ngày lập; trước đây đổi ngày lập mà ngày thu đứng yên nên phiếu nằm ở hai tháng khác nhau. */
        {
          key: "paid_date",
          label: "Ngày thu",
          type: "date",
          half: true,
          required: true,
          hidden: () => !invoice?.paid,
          hint: "Báo cáo tài chính tính doanh thu theo ngày này",
        },
        { key: "sessions", label: "Số buổi", type: "number", half: true, hint: "Để 0 thì lấy theo gói của học viên" },
        { key: "base_fee", label: "Học phí gói", type: "money", half: true, hint: "Để 0 thì lấy theo gói của học viên" },
        { key: "discount_pct", label: "Giảm giá (%)", type: "number", half: true, advanced: true },
        { key: "deduction", label: "Giảm trừ", type: "money", half: true, advanced: true },
        { key: "note", label: "Ghi chú", advanced: true },
        { key: "maker", label: "Người lập phiếu", type: "select", half: true, options: peopleOptions(m, false, String(initial.maker ?? maker)), advanced: true },
        { key: "advisor", label: "Người tư vấn, chốt", type: "select", half: true, allowEmpty: "Không có", options: peopleOptions(m, true, String(initial.advisor ?? "")), advanced: true },
      ]}
      onSubmit={async (v) => {
        const s = m.student(String(v.student_id))
        if (!s) return "Chọn học viên"
        const sessions = Number(v.sessions) || Number(s.package_sessions) || 8
        const base = Number(v.base_fee) || Number(s.package_fee) || 0
        const disc = Number(v.discount_pct) || 0
        const ded = Number(v.deduction) || 0
        const row = {
          ...(invoice ?? { paid: false, paid_date: null, method: "", collector: "", meta: {} }),
          student_id: s.id,
          kind: v.kind === "renew" ? "renew" : "new",
          issue_date: String(v.issue_date),
          ...(invoice?.paid ? { paid_date: String(v.paid_date) } : {}),
          sessions,
          base_fee: base,
          discount_pct: disc,
          deduction: ded,
          amount: calcAmount(base, disc, ded),
          note: String(v.note ?? ""),
          maker: String(v.maker || "") || m.settings.default_maker || "Quản lý",
          advisor: String(v.advisor ?? ""),
        }
        const saved = await mut.save("invoices", row as Record<string, unknown>, invoice ? "Đã lưu phiếu" : `Đã tạo phiếu ${money(row.amount)}`)
        if (!invoice) onCreated?.(saved as unknown as Invoice)
      }}
      submitLabel={invoice ? "Lưu phiếu" : "Tạo phiếu"}
    />
  )
}

export function PayFormDialog({ open, onOpenChange, invoice, onPaid }: { open: boolean; onOpenChange: (v: boolean) => void; invoice: Invoice | null; onPaid?: () => void }) {
  const m = useM()
  const mut = useMutations()
  const maker = useCurrentMaker()
  const s = invoice ? m.student(invoice.student_id) : undefined
  const collector = invoice?.collector || maker
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Thu tiền"
      description={invoice ? `${s?.name ?? ""} · ${invoice.sessions} buổi · ${money(invoice.amount)}` : undefined}
      initial={{ paid_date: today(), method: PAY_METHODS[0], collector }}
      fields={[
        { key: "paid_date", label: "Ngày thu", type: "date", required: true },
        { key: "method", label: "Hình thức", type: "select", options: PAY_METHODS.map((x) => ({ value: x, label: x })) },
        { key: "collector", label: "Người thu", type: "select", options: peopleOptions(m, false, collector), hint: `Mặc định: ${collector}`, advanced: true },
      ]}
      onSubmit={async (v) => {
        if (!invoice) return
        await mut.patch(
          "invoices",
          invoice.id,
          { paid: true, paid_date: String(v.paid_date), method: String(v.method ?? ""), collector: String(v.collector ?? "") },
          `Đã thu ${money(invoice.amount)}`,
        )
        onPaid?.()
      }}
      submitLabel="Xác nhận đã thu"
    />
  )
}

/** Thu tiền một chạm: ngày hôm nay, người thu là người đang dùng app. */
export function useQuickPay() {
  const mut = useMutations()
  const maker = useCurrentMaker()
  return useCallback(
    async (invs: Invoice[], method: string) => {
      const todo = invs.filter((i) => !i.paid)
      for (const i of todo) await mut.patch("invoices", i.id, { paid: true, paid_date: today(), method, collector: maker })
      const total = todo.reduce((a, i) => a + (Number(i.amount) || 0), 0)
      if (todo.length) toast.success(`Đã thu ${money(total)} · ${method}`)
    },
    [mut, maker],
  )
}

/** Nút "Thu tiền": bấm mở chọn hình thức (Chuyển khoản / Tiền mặt), chọn là thu xong.
    onMore: mở form đầy đủ (chọn ngày, người thu khác). */
export function QuickPayButton({ invoices, onPaid, onMore, size = "sm", variant = "outline", label = "Thu tiền", className }: {
  invoices: Invoice[]
  onPaid?: () => void
  onMore?: () => void
  size?: "sm" | "default"
  variant?: "outline" | "default"
  label?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const pay = useQuickPay()
  const maker = useCurrentMaker()
  const todo = invoices.filter((i) => !i.paid)
  if (!todo.length) return null
  const total = todo.reduce((a, i) => a + (Number(i.amount) || 0), 0)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size={size} variant={variant} className={className} onClick={(e) => e.stopPropagation()}>
          <Wallet /> {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 gap-3 p-3" onClick={(e) => e.stopPropagation()}>
        <div>
          <p className="text-sm font-semibold tabular-nums">Thu {money(total)}</p>
          <p className="text-xs text-muted">Hôm nay · người thu: {maker}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {PAY_METHODS.map((method) => (
            <Button
              key={method}
              size="default"
              variant="outline"
              className="h-auto min-h-14 flex-col gap-1 px-2 py-2"
              isLoading={busy === method}
              onClick={async () => {
                setBusy(method)
                try {
                  await pay(todo, method)
                  setOpen(false)
                  onPaid?.()
                } finally {
                  setBusy(null)
                }
              }}
            >
              {busy === method ? null : method === "Tiền mặt" ? <Banknote /> : <Landmark />}
              <span className="text-xs">{method}</span>
            </Button>
          ))}
        </div>
        {onMore ? (
          <Button
            size="sm"
            variant="ghost"
            className="w-full"
            onClick={() => {
              setOpen(false)
              onMore()
            }}
          >
            <CalendarDays /> Chọn ngày, người thu khác
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
