/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Báo học phí hàng loạt: một nút "Tạo phiếu cho tất cả (N)" → xác nhận danh sách + tổng tiền → tạo phiếu
   → ô "Gửi lần lượt" đi qua từng phiếu (tên, số tiền, mã QR, tải ảnh QR) với "Đã gửi · tiếp" / "Bỏ qua".
   Dùng ở Học phí (khung Sắp hết buổi) và Tổng quan. */
import { useEffect, useState } from "react"
import { BellRing, CheckCheck, Download, FileText, SkipForward, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Subject } from "@/components/common"
import { ConfirmDialog } from "@/components/form-dialog"
import { useBulkRenew } from "@/components/fees/invoice-forms"
import { PrintDocDialog, downloadQr } from "@/components/fees/print-doc"
import { PersonAvatar } from "@/components/person-avatar"
import { invoiceKind, qrContent, qrUrl } from "@/lib/domain"
import { money, noAccent, phoneFmt } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Invoice } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Đi qua từng phiếu vừa tạo để gửi cho phụ huynh. Chỉ đếm trên máy này, không ghi gì vào phiếu. */
export function SendSheet({ ids, open, onOpenChange }: { ids: string[]; open: boolean; onOpenChange: (v: boolean) => void }) {
  const m = useM()
  const [idx, setIdx] = useState(0)
  const [state, setState] = useState<Record<string, "sent" | "skip">>({})
  const [doc, setDoc] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setIdx(0)
      setState({})
    }
  }, [open, ids])
  const invs = ids.map((id) => m.db.invoices.find((i) => i.id === id)).filter(Boolean) as Invoice[]
  const n = invs.length
  const cur = invs[idx]
  const sent = Object.values(state).filter((x) => x === "sent").length
  const skipped = invs.filter((i) => state[i.id] === "skip")
  const s = cur ? m.student(cur.student_id) : undefined
  const content = cur ? qrContent(m, [cur]) : ""
  const qr = cur && m.settings.bank_account ? qrUrl(m.settings, cur.amount, content) : ""
  const mark = (v: "sent" | "skip") => {
    if (!cur) return
    setState((o) => ({ ...o, [cur.id]: v }))
    setIdx(idx + 1)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="gap-0 bg-surface p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="gap-2 border-b border-border px-5 pt-5 pb-4">
          <SheetTitle className="pr-8 text-lg font-semibold">Gửi phiếu báo lần lượt</SheetTitle>
          <SheetDescription className="text-sm text-muted">
            {cur ? (
              <>
                Phiếu <span className="font-medium text-foreground tabular-nums">{idx + 1}/{n}</span> · đã gửi <span className="tabular-nums">{sent}</span>
              </>
            ) : (
              `Xong ${n} phiếu`
            )}
          </SheetDescription>
          <div className="h-1.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={Math.min(idx, n)}>
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${n ? (Math.min(idx, n) / n) * 100 : 0}%` }} />
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {cur ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <PersonAvatar name={s?.name ?? "?"} seed={s?.id ?? cur.id} size={44} />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold">{s?.name ?? "(đã xoá)"}</p>
                  <p className="truncate text-sm text-muted">{[s?.parent ? `PH: ${s.parent}` : "", s?.phone ? phoneFmt(s.phone) : ""].filter(Boolean).join(" · ") || "—"}</p>
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-3 rounded-xl border border-border bg-table-head px-4 py-3">
                <span className="min-w-0 text-sm text-muted">
                  <Subject name={s?.subject ?? ""} className="text-foreground" /> {invoiceKind(cur)} · {cur.sessions} buổi
                </span>
                <span className="shrink-0 text-xl font-semibold tabular-nums">{money(cur.amount)}</span>
              </div>
              {qr ? (
                <div className="flex flex-col items-center gap-2">
                  <img src={qr} alt={`Mã QR chuyển khoản ${money(cur.amount)}`} className="w-56 rounded-lg border border-border bg-white" />
                  <p className="text-center text-xs text-muted">Nội dung: {content}</p>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-4 text-center text-sm text-pretty text-muted">Chưa có tài khoản nhận tiền ở Cài đặt nên chưa có mã QR.</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                {qr ? (
                  <Button onClick={() => void downloadQr(qr, `QR-${noAccent(s?.name ?? "").replace(/[^A-Za-z0-9]+/g, "-")}-${cur.amount}.png`)}>
                    <Download /> Tải ảnh QR
                  </Button>
                ) : null}
                <Button onClick={() => setDoc(cur.id)} className={cn(!qr && "col-span-2")}>
                  <FileText /> Xem phiếu · gửi ảnh
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--success)]">
                <CheckCheck className="size-6" aria-hidden />
              </span>
              <p className="text-base font-semibold">
                Đã gửi {sent}/{n} phiếu
              </p>
              {skipped.length ? (
                <p className="text-sm text-pretty text-muted">Bỏ qua: {skipped.map((i) => m.student(i.student_id)?.name ?? "—").join(", ")}. Các phiếu này vẫn nằm ở mục Chưa thu.</p>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-border px-5 py-4">
          {cur ? (
            <>
              <Button variant="outline" onClick={() => mark("skip")}>
                <SkipForward /> Bỏ qua
              </Button>
              <Button variant="default" className="ml-auto" onClick={() => mark("sent")}>
                <Send /> Đã gửi · tiếp
              </Button>
            </>
          ) : (
            <Button variant="default" className="ml-auto" onClick={() => onOpenChange(false)}>
              Xong
            </Button>
          )}
        </div>
      </SheetContent>
      {doc ? <PrintDocDialog open onOpenChange={(v) => !v && setDoc(null)} ids={[doc]} receipt={false} /> : null}
    </Sheet>
  )
}

/** Nút "Tạo phiếu cho tất cả (N)": xác nhận → tạo phiếu → gửi lần lượt. Ẩn khi ít hơn `min` học viên cần báo. */
export function BulkRenewAction({ min = 2, className, size = "default" }: { min?: number; className?: string; size?: "default" | "sm" }) {
  const m = useM()
  const { candidates, run } = useBulkRenew()
  const [confirm, setConfirm] = useState(false)
  const [ids, setIds] = useState<string[] | null>(null)
  const total = candidates.reduce((a, s) => a + (Number(s.package_fee) || 0), 0)
  return (
    <>
      {candidates.length >= min ? (
        <Button variant="default" size={size} className={className} onClick={() => setConfirm(true)}>
          <BellRing /> Tạo phiếu cho tất cả ({candidates.length})
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Tạo ${candidates.length} phiếu báo gia hạn?`}
        description={
          <span className="flex flex-col gap-2">
            <span>Mỗi học viên một phiếu theo gói đang học, tổng {money(total)}. Tạo xong sẽ mở ô gửi lần lượt cho phụ huynh.</span>
            <span className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-lg border border-border bg-table-head px-3 py-2 text-foreground">
              {candidates.map((s) => (
                <span key={s.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  <span className="shrink-0 text-muted tabular-nums">còn {m.remaining.get(s.id) ?? 0} · {money(s.package_fee)}</span>
                </span>
              ))}
            </span>
          </span>
        }
        confirmLabel={`Tạo ${candidates.length} phiếu`}
        onConfirm={async () => {
          const created = await run()
          if (created.length) setIds(created)
        }}
      />
      <SendSheet ids={ids ?? []} open={!!ids} onOpenChange={(o) => !o && setIds(null)} />
    </>
  )
}
