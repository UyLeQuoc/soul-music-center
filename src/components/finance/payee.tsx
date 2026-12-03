/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Tài khoản ngân hàng nhận lương của GV / NV + QR chuyển lương theo tháng (payQR / bankCell của app v8-1).
   Chỉ quản trị viên đọc / ghi được (RLS). */
import { useEffect, useState } from "react"
import { Download, Landmark, Pencil } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MonthNav } from "@/components/common"
import { FormDialog, MoneyInput } from "@/components/form-dialog"
import { BANK_HINT } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { payReport, staffPay } from "@/lib/domain"
import { money, noAccent } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { PayeeAccount } from "@/lib/types"
import { cn } from "@/lib/utils"

export type PayeeType = PayeeAccount["person_type"]

export function usePayee(type: PayeeType, id: string) {
  const m = useM()
  return m.db.payeeAccounts.find((x) => x.person_type === type && x.person_id === id)
}

/** Ba trường tài khoản nhận lương — dùng chung cho form Giáo viên, Nhân viên và hộp sửa tài khoản. */
export const PAYEE_FIELDS = [
  { key: "bank_code", label: "Ngân hàng nhận lương (mã)", placeholder: "MB", hint: `VD: ${BANK_HINT}`, half: true },
  { key: "account_no", label: "Số tài khoản", placeholder: "0123456789", half: true },
  { key: "holder", label: "Tên chủ tài khoản (không dấu)", placeholder: "NGUYEN VAN A" },
]
export const cleanPayee = (v: Record<string, unknown>) => ({
  bank_code: String(v.bank_code ?? "").trim().toUpperCase(),
  account_no: String(v.account_no ?? "").replace(/\s+/g, ""),
  holder: noAccent(String(v.holder ?? "")).trim().toUpperCase(),
})

export function PayeeFormDialog({ open, onOpenChange, type, id, name }: { open: boolean; onOpenChange: (v: boolean) => void; type: PayeeType; id: string; name: string }) {
  const mut = useMutations()
  const acc = usePayee(type, id)
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Tài khoản nhận lương — ${name}`}
      description="Dùng để tạo mã QR chuyển lương. Chỉ quản trị viên thấy."
      initial={{ bank_code: acc?.bank_code ?? "", account_no: acc?.account_no ?? "", holder: acc?.holder ?? noAccent(name).toUpperCase() }}
      fields={PAYEE_FIELDS.map((f) => ({ ...f, required: f.key !== "holder" }))}
      submitLabel="Lưu tài khoản"
      onSubmit={async (v) => {
        await mut.setPayee(type, id, cleanPayee(v))
      }}
    />
  )
}

/** Ô "Tài khoản / QR" trong bảng lương. */
export function BankCell({ type, id, name, month, className }: { type: PayeeType; id: string; name: string; month: string; className?: string }) {
  const acc = usePayee(type, id)
  const [qr, setQr] = useState(false)
  const [edit, setEdit] = useState(false)
  return (
    <>
      {acc?.account_no ? (
        <Button size="sm" className={cn("max-w-44", className)} onClick={() => setQr(true)} title={`QR chuyển lương cho ${name}`}>
          <Landmark />
          <span className="truncate tabular-nums">
            {acc.bank_code} · {acc.account_no}
          </span>
        </Button>
      ) : (
        <Button size="sm" variant="ghost" className={cn("text-[var(--warning)] hover:text-[var(--warning)]", className)} onClick={() => setEdit(true)}>
          Chưa có TK · thêm
        </Button>
      )}
      {qr ? <PayrollQrDialog open onOpenChange={setQr} type={type} id={id} name={name} month={month} onEditAccount={() => setEdit(true)} /> : null}
      <PayeeFormDialog open={edit} onOpenChange={setEdit} type={type} id={id} name={name} />
    </>
  )
}

async function downloadImage(url: string, fileName: string) {
  try {
    const r = await fetch(url)
    if (!r.ok) throw new Error(String(r.status))
    const blob = await r.blob()
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  } catch {
    window.open(url, "_blank", "noopener")
    toast("Máy chủ ảnh không cho tải trực tiếp, đã mở ảnh ở tab mới để lưu")
  }
}

export function PayrollQrDialog({ open, onOpenChange, type, id, name, month: initialMonth, onEditAccount }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  type: PayeeType
  id: string
  name: string
  month: string
  onEditAccount: () => void
}) {
  const m = useM()
  const acc = usePayee(type, id)
  const [month, setMonth] = useState(initialMonth)
  const a = `${month}-01`
  const b = `${month}-31`
  let net = 0
  let detail = ""
  if (type === "teacher") {
    const r = payReport(m, a, b).payRows.find((x) => x.t.id === id)
    net = r ? r.pay - r.deduct : 0
    detail = r ? `Lương ${money(r.pay)}${r.deduct ? ` − trừ đi trễ ${money(r.deduct)}` : ""} = thực nhận ${money(net)}` : ""
  } else {
    const r = staffPay(m, a, b).find((x) => x.s.id === id)
    net = r ? r.total : 0
    detail = r ? `Lương giờ ${money(r.wage)} + hoa hồng / thưởng ${money(r.commission)} = thực nhận ${money(net)}` : ""
  }
  const [mm, yy] = [month.slice(5, 7), month.slice(0, 4)]
  const defaultText = `SOUL THANH TOAN LUONG ${type === "teacher" ? "GIAO VIEN" : "NHAN VIEN"} THANG ${mm}-${yy}`.slice(0, 50)
  const [amount, setAmount] = useState(Math.max(0, Math.round(net)))
  const [text, setText] = useState(defaultText)
  useEffect(() => {
    setAmount(Math.max(0, Math.round(net)))
    setText(defaultText)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month])
  const bank = (acc?.bank_code ?? "").toUpperCase()
  const no = acc?.account_no ?? ""
  const holder = acc?.holder || noAccent(name).toUpperCase()
  const url = `https://img.vietqr.io/image/${encodeURIComponent(bank)}-${encodeURIComponent(no)}-compact2.png?amount=${Math.round(amount) || 0}&addInfo=${encodeURIComponent(text)}&accountName=${encodeURIComponent(holder)}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-md">
        <DialogHeader className="border-b border-border px-5 pt-5 pb-4">
          <DialogTitle className="text-base font-semibold">QR chuyển lương — {name}</DialogTitle>
          <DialogDescription className="tabular-nums">
            {type === "teacher" ? "Giáo viên" : "Nhân viên"} · {bank} · {no} · {holder}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted">Lương tháng</span>
            <MonthNav value={month} onChange={setMonth} />
          </div>
          {detail ? <p className="text-xs text-pretty text-muted tabular-nums">{detail}</p> : null}
          <div className="grid grid-cols-1 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pq-amount">Số tiền</Label>
              <MoneyInput id="pq-amount" value={amount} onChange={setAmount} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pq-text">Nội dung chuyển khoản</Label>
              <Input id="pq-text" value={text} maxLength={50} onChange={(e) => setText(noAccent(e.target.value).toUpperCase())} />
              <p className="text-xs text-muted">Tối đa 50 ký tự, không dấu.</p>
            </div>
          </div>
          <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-white p-4">
            <img src={url} alt={`Mã QR chuyển ${money(amount)} cho ${name}`} className="size-56 object-contain" />
            <p className="text-center text-sm tabular-nums">
              <span className="font-semibold">{money(amount)}</span>
              <span className="block text-xs text-muted">{text}</span>
            </p>
          </div>
        </div>
        <DialogFooter className="m-0 border-t border-border px-5 py-4">
          <Button
            onClick={() => {
              onOpenChange(false)
              onEditAccount()
            }}
          >
            <Pencil /> Sửa tài khoản
          </Button>
          <Button variant="default" onClick={() => void downloadImage(url, `QR-luong-${noAccent(name).replace(/[^A-Za-z0-9]+/g, "-")}-${month}.png`)}>
            <Download /> Tải ảnh QR
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
