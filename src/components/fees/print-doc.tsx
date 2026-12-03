/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Phiếu báo học phí / Biên lai học phí — giữ đúng khuôn giấy của app cũ (màu đỏ phiếu báo, cam biên lai,
   chữ serif, bảng kẻ ô, QR VietQR). Tài liệu dùng style inline để in qua iframe ra đúng như trên màn hình:
   in thẳng từ Dialog thì khung Dialog (fixed + transform, cuộn trong) cắt mất phiếu khi in. */
import { useEffect, useMemo, useRef, useState } from "react"
import { Printer, Receipt } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MoneyInput } from "@/components/form-dialog"
import { QuickPayButton } from "@/components/fees/invoice-forms"
import { ShareImageButtons } from "@/components/share-image"
import { downloadBlob, pngName, qrPng } from "@/lib/doc-image"
import { invoiceKind, qrContent, qrUrl } from "@/lib/domain"
import { money, noAccent, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Invoice } from "@/lib/types"
import { cn } from "@/lib/utils"

/* Màu của tờ phiếu giấy (bản sắc tài liệu của trung tâm, không phải màu giao diện app). */
const DOC_RED = "#c00000"
const DOC_ORANGE = "#e8890c"

const uniq = (a: (string | null | undefined)[]) => [...new Set(a.filter(Boolean) as string[])].join(", ")

function printHtml(html: string, title: string) {
  const f = document.createElement("iframe")
  Object.assign(f.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" })
  document.body.appendChild(f)
  const d = f.contentDocument!
  d.open()
  d.write(
    `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${title.replace(/</g, "")}</title>` +
      `<style>@page{margin:12mm}html,body{margin:0;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>` +
      `</head><body>${html}</body></html>`,
  )
  d.close()
  const imgs = Array.from(d.images)
  Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => (i.onload = i.onerror = () => r(null)))))).then(() => {
    f.contentWindow?.focus()
    f.contentWindow?.print()
    setTimeout(() => f.remove(), 1500)
  })
}

/** Tải ảnh QR (PNG thật) để gửi qua Zalo; không tải được thì mở ảnh ở tab mới để lưu tay. */
export async function downloadQr(url: string, fileName: string) {
  try {
    downloadBlob(await qrPng(url), fileName)
  } catch {
    window.open(url, "_blank", "noopener")
  }
}

export function PrintDocDialog({ open, onOpenChange, ids, receipt: receiptProp, onMorePay }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  ids: string[]
  receipt: boolean
  /** Mở form thu tiền đầy đủ (chọn ngày, người thu) cho một phiếu */
  onMorePay?: (inv: Invoice) => void
}) {
  const m = useM()
  const vs = useMemo(() => ids.map((id) => m.db.invoices.find((x) => x.id === id)).filter(Boolean) as Invoice[], [ids, m.db.invoices])
  const s = m.settings
  const [receipt, setReceipt] = useState(receiptProp)
  const col = receipt ? DOC_ORANGE : DOC_RED
  const multi = vs.length > 1
  const total = vs.reduce((a, v) => a + (Number(v.amount) || 0), 0)
  const autoContent = useMemo(() => (vs.length ? qrContent(m, vs) : ""), [m, vs])
  const [qrAmount, setQrAmount] = useState(total)
  const [qrText, setQrText] = useState(autoContent)
  useEffect(() => {
    if (open) {
      setQrAmount(total)
      setQrText(autoContent)
      setReceipt(receiptProp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ids.join(","), receiptProp])
  const docRef = useRef<HTMLDivElement>(null)
  if (!vs.length) return null

  const v0 = vs[0]
  const allPaid = vs.every((v) => v.paid)
  const docDate = vs.map((v) => (receipt ? v.paid_date || v.issue_date : v.issue_date)).sort().pop()
  const parents = uniq(vs.map((v) => m.student(v.student_id)?.parent))
  const showQr = !receipt && !!s.bank_account
  const dis = (v: Invoice) => [v.discount_pct ? `${v.discount_pct}%` : "", v.deduction ? `- ${money(v.deduction)}` : ""].filter(Boolean).join(" ")
  const title = `${receipt ? "Bien lai hoc phi" : "Phieu bao hoc phi"} - ${noAccent(uniq(vs.map((v) => m.student(v.student_id)?.name)))} - ${vd(docDate)}`

  const cell: React.CSSProperties = { border: "1px solid #999", padding: "6px 8px", textAlign: "left", verticalAlign: "top", color: "#000" }
  const head: React.CSSProperties = { ...cell, fontWeight: 700, fontSize: 12.5, textTransform: "uppercase", verticalAlign: "middle" }
  /** Số phiếu để tra lại: BL/PB-ddmmyy-4 ký tự đầu mã phiếu */
  const docNo = `${receipt ? "BL" : "PB"}-${(docDate ?? "").slice(2).split("-").reverse().join("")}-${vs.map((v) => v.id.slice(0, 4).toUpperCase()).join("")}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("flex max-h-[92dvh] flex-col gap-0 p-0", multi ? "sm:max-w-3xl" : "sm:max-w-2xl")}>
        <DialogHeader className="border-b border-border px-5 pt-5 pb-4">
          <DialogTitle className="text-base font-semibold">{receipt ? (multi ? "Biên lai gộp" : "Biên lai học phí") : multi ? "Phiếu báo gộp" : "Phiếu báo học phí"}</DialogTitle>
          <DialogDescription>Gửi qua Zalo: bấm Chép ảnh rồi dán vào khung chat (điện thoại: Gửi ảnh → chọn Zalo). Cần giấy thì In phiếu.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {showQr ? (
            <div className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-border bg-background p-3 sm:grid-cols-[180px_minmax(0,1fr)]">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="qr-amount">Số tiền QR</Label>
                <MoneyInput id="qr-amount" value={qrAmount} onChange={setQrAmount} />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="qr-text">Nội dung chuyển khoản</Label>
                <Input id="qr-text" value={qrText} maxLength={50} onChange={(e) => setQrText(e.target.value)} />
              </div>
              <p className="text-xs text-pretty text-muted sm:col-span-2">
                Sửa được số tiền (khách chuyển một phần) và nội dung, mã QR đổi theo. Nội dung tối đa 50 ký tự, nên viết không dấu. Phần này không in ra.
              </p>
            </div>
          ) : null}

          <div className="overflow-x-auto rounded-lg border border-border">
            <div
              id="print-area"
              ref={docRef}
              style={{ background: "#fff", color: "#000", padding: 24, minWidth: 560, fontFamily: '"Times New Roman", Times, serif', fontSize: 15, lineHeight: 1.45 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <img src={`${window.location.origin}/brand/logo-dark.png`} alt={s.center_name} style={{ height: 44, width: "auto", display: "block" }} />
                <div style={{ borderLeft: "1px solid #ddd", paddingLeft: 14 }}>
                  <div style={{ color: col, fontSize: 18, fontWeight: 700 }}>{s.center_name}</div>
                  {s.address ? <div style={{ fontSize: 12, color: "#666" }}>{s.address}</div> : null}
                </div>
              </div>
              <h2 style={{ color: col, fontSize: 30, margin: "22px 0 6px", fontWeight: 700 }}>{receipt ? "BIÊN LAI HỌC PHÍ" : "PHIẾU BÁO HỌC PHÍ"}</h2>
              {parents ? (
                <div>
                  <b>Phụ huynh:</b> {parents}
                </div>
              ) : null}
              <div>
                <b>Loại:</b> {multi ? `Gộp ${vs.length} học viên` : invoiceKind(v0)}
              </div>
              <div>
                <b>Ngày xuất phiếu:</b> {vd(docDate)}
                <span style={{ float: "right", fontSize: 12, color: "#666" }}>Số: {docNo}</span>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 14 }}>
                <thead>
                  <tr>
                    <th style={head}>STT</th>
                    <th style={head}>Tên học viên</th>
                    <th style={head}>Môn học - Trình độ</th>
                    <th style={head}>Số buổi</th>
                    <th style={head}>{receipt ? "Đã thanh toán" : "Học phí"}</th>
                    {multi ? <th style={head}>Giảm giá</th> : null}
                    {multi ? <th style={head}>Thành tiền</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {vs.map((v, n) => {
                    const x = m.student(v.student_id)
                    return (
                      <tr key={v.id}>
                        <td style={cell}>{n + 1}</td>
                        <td style={cell}>
                          <b>{x?.name ?? ""}</b>
                          {x?.code ? (
                            <>
                              <br />
                              <small>Mã HV: {x.code}</small>
                            </>
                          ) : null}
                        </td>
                        <td style={cell}>{`${x?.subject ?? ""} - ${x?.level ?? ""}`}</td>
                        <td style={cell}>{v.sessions}</td>
                        <td style={cell}>{money(v.base_fee)}</td>
                        {multi ? <td style={cell}>{dis(v) || "—"}</td> : null}
                        {multi ? (
                          <td style={cell}>
                            <b>{money(v.amount)}</b>
                          </td>
                        ) : null}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, gap: 16 }}>
                <div>
                  {multi ? (
                    <b style={{ color: col }}>TỔNG CỘNG {vs.length} HỌC VIÊN</b>
                  ) : (
                    <>
                      <b style={{ color: col }}>GIẢM GIÁ - ƯU ĐÃI</b>
                      <br />
                      {dis(v0)}
                    </>
                  )}
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, color: col, whiteSpace: "nowrap" }}>{money(total)}</div>
              </div>
              {receipt ? (
                <p style={{ margin: "12px 0" }}>
                  <b style={{ color: col }}>HÌNH THỨC THANH TOÁN:</b> {uniq(vs.map((v) => v.method))}
                  {uniq(vs.map((v) => v.collector)) ? (
                    <>
                      <br />
                      <b style={{ color: col }}>NGƯỜI THU TIỀN:</b> {uniq(vs.map((v) => v.collector))}
                    </>
                  ) : null}
                </p>
              ) : null}
              <p style={{ margin: "12px 0" }}>
                <i>Ghi chú: {uniq(vs.map((v) => v.note))}</i>
              </p>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
                {showQr ? (
                  <div>
                    <b style={{ color: col }}>QR THANH TOÁN</b>
                    <br />
                    <img src={qrUrl(s, qrAmount, qrText)} alt="Mã QR chuyển khoản" style={{ width: 170, height: "auto", display: "block" }} />
                    <div style={{ fontSize: 12, maxWidth: 210 }}>
                      Số tiền: <b>{money(qrAmount)}</b>
                      <br />
                      Nội dung CK: <b>{qrText}</b>
                    </div>
                  </div>
                ) : (
                  <div />
                )}
                <div style={{ textAlign: "center" }}>
                  <b style={{ color: col }}>Người lập phiếu</b>
                  <br />
                  <br />
                  <br />
                  {uniq(vs.map((v) => v.maker || s.default_maker || "Quản lý"))}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-border px-5 py-4 sm:flex-row sm:items-center">
          <Button onClick={() => onOpenChange(false)} className="sm:mr-auto">
            Đóng
          </Button>
          {!receipt && allPaid ? (
            <Button onClick={() => setReceipt(true)}>
              <Receipt /> Xem biên lai
            </Button>
          ) : null}
          {!receipt ? (
            <QuickPayButton
              invoices={vs}
              size="default"
              label={multi ? `Thu tiền ${vs.filter((v) => !v.paid).length} phiếu` : "Thu tiền"}
              onPaid={() => setReceipt(true)}
              onMore={!multi && onMorePay ? () => onMorePay(v0) : undefined}
            />
          ) : null}
          <Button onClick={() => docRef.current && printHtml(docRef.current.outerHTML, title)}>
            <Printer /> {receipt ? "In biên lai" : "In phiếu"}
          </Button>
          {/* Gửi phiếu dạng ảnh qua Zalo: máy tính chép ảnh rồi dán, điện thoại mở bảng chia sẻ */}
          <ShareImageButtons
            target={docRef}
            title={title}
            fileName={pngName(receipt ? "Bien-lai" : "Phieu-bao", uniq(vs.map((v) => m.student(v.student_id)?.name)), docDate)}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
