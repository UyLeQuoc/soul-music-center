/* Phiếu học phí: tạo phiếu gia hạn nhanh (mkInv), form phiếu (editInv), form thu tiền (payInv).
   Dùng chung cho trang Học phí và trang Học viên. */
import { useCallback } from "react"
import { FormDialog } from "@/components/form-dialog"
import { displayName, useAuth } from "@/lib/auth"
import { PAY_METHODS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { calcAmount, peopleOptions } from "@/lib/domain"
import { byName, money, today } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Invoice } from "@/lib/types"

/** Người đang dùng app, rơi về người lập phiếu mặc định trong Cài đặt, rồi "Quản lý". */
export function useCurrentMaker() {
  const { profile } = useAuth()
  const m = useM()
  return displayName(profile) || m.settings.default_maker || "Quản lý"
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
      const fee = Number(s.package_fee) || 0
      return mut.save(
        "invoices",
        {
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
        } as Record<string, unknown>,
        `Đã tạo phiếu báo cho ${s.name}`,
      )
    },
    [m, mut, maker],
  )
}

export function InvoiceFormDialog({ open, onOpenChange, invoice }: { open: boolean; onOpenChange: (v: boolean) => void; invoice?: Invoice | null }) {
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
        { key: "sessions", label: "Số buổi", type: "number", half: true, hint: "Để 0 thì lấy theo gói của học viên" },
        { key: "base_fee", label: "Học phí gói", type: "money", half: true, hint: "Để 0 thì lấy theo gói của học viên" },
        { key: "discount_pct", label: "Giảm giá (%)", type: "number", half: true },
        { key: "deduction", label: "Giảm trừ", type: "money", half: true },
        { key: "note", label: "Ghi chú" },
        { key: "maker", label: "Người lập phiếu", type: "select", half: true, options: peopleOptions(m, false, String(initial.maker ?? maker)) },
        { key: "advisor", label: "Người tư vấn, chốt", type: "select", half: true, allowEmpty: "Không có", options: peopleOptions(m, true, String(initial.advisor ?? "")) },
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
          sessions,
          base_fee: base,
          discount_pct: disc,
          deduction: ded,
          amount: calcAmount(base, disc, ded),
          note: String(v.note ?? ""),
          maker: String(v.maker || "") || m.settings.default_maker || "Quản lý",
          advisor: String(v.advisor ?? ""),
        }
        await mut.save("invoices", row as Record<string, unknown>, invoice ? "Đã lưu phiếu" : `Đã tạo phiếu ${money(row.amount)}`)
      }}
      submitLabel={invoice ? "Lưu phiếu" : "Tạo phiếu"}
    />
  )
}

export function PayFormDialog({ open, onOpenChange, invoice }: { open: boolean; onOpenChange: (v: boolean) => void; invoice: Invoice | null }) {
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
        { key: "method", label: "Hình thức", type: "select", half: true, options: PAY_METHODS.map((x) => ({ value: x, label: x })) },
        { key: "collector", label: "Người thu", type: "select", half: true, options: peopleOptions(m, false, collector) },
      ]}
      onSubmit={async (v) => {
        if (!invoice) return
        await mut.patch(
          "invoices",
          invoice.id,
          { paid: true, paid_date: String(v.paid_date), method: String(v.method ?? ""), collector: String(v.collector ?? "") },
          `Đã thu ${money(invoice.amount)}`,
        )
      }}
      submitLabel="Xác nhận đã thu"
    />
  )
}
