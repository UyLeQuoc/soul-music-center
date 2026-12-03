/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Thống kê buổi học trong khoá (bản v5 stuRep) — tờ in gửi phụ huynh. Style inline để in qua iframe đúng như trên màn. */
import { useEffect, useRef, useState } from "react"
import { History, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { courseReport } from "@/lib/domain"
import { DAYS, noAccent, parseDate, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"

const STATUS_TEXT = { P: "Có mặt", L: "Nghỉ có phép", A: "Nghỉ không phép", B: "Học bù" } as const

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
  // Chờ logo tải xong rồi mới in, không thì bản in thiếu logo.
  const imgs = Array.from(d.images)
  Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => (i.onload = i.onerror = () => r(null)))))).then(() => {
    f.contentWindow?.focus()
    f.contentWindow?.print()
    setTimeout(() => f.remove(), 1500)
  })
}

export function CourseReportDialog({ open, onOpenChange, studentId }: { open: boolean; onOpenChange: (v: boolean) => void; studentId: string | null }) {
  const m = useM()
  const [all, setAll] = useState(false)
  useEffect(() => {
    if (open) setAll(false)
  }, [open, studentId])
  const docRef = useRef<HTMLDivElement>(null)
  const s = studentId ? m.student(studentId) : undefined
  if (!s) return null
  const r = courseReport(m, s.id, all)

  const cell: React.CSSProperties = { border: "1px solid #999", padding: "5px 8px", textAlign: "left", verticalAlign: "top", color: "#000" }
  const head: React.CSSProperties = { ...cell, fontWeight: 700, background: "#f2f2f2" }
  const course = r.lastPaid ? `${r.lastPaid.sessions || ""} buổi · bắt đầu tính từ ${vd(r.lastPaid.paid_date)}` : "chưa có phiếu thu"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border px-5 pt-5 pb-4">
          <DialogTitle className="text-base font-semibold">Thống kê buổi học · {s.name}</DialogTitle>
          <DialogDescription>Gửi phụ huynh xem học viên đã đi học những buổi nào trong khoá. Bấm In hoặc chọn Lưu thành PDF trong hộp in.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="overflow-x-auto rounded-lg border border-border">
            <div ref={docRef} style={{ background: "#fff", color: "#000", padding: 24, minWidth: 560, fontFamily: '"Times New Roman", Times, serif', fontSize: 15, lineHeight: 1.45 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <img src={`${window.location.origin}/brand/logo-dark.png`} alt={m.settings.center_name} style={{ height: 44, width: "auto", display: "block" }} />
                <div style={{ borderLeft: "1px solid #ddd", paddingLeft: 14 }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{m.settings.center_name}</div>
                  {m.settings.address ? <div style={{ fontSize: 12, color: "#666" }}>{m.settings.address}</div> : null}
                </div>
              </div>
              <h2 style={{ fontSize: 26, margin: "14px 0 8px", fontWeight: 700 }}>THỐNG KÊ BUỔI HỌC{r.from ? " TRONG KHÓA" : ""}</h2>
              <div>
                <b>Học viên:</b> {s.name}
                {s.code ? ` (${s.code})` : ""}
              </div>
              <div>
                <b>Môn học – Trình độ:</b> {s.subject} – {s.level}
              </div>
              {s.parent ? (
                <div>
                  <b>Phụ huynh:</b> {s.parent}
                </div>
              ) : null}
              <div>
                <b>Khóa học:</b> {course}
                {all ? " (đang xem toàn bộ lịch sử)" : ""}
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 14 }}>
                <thead>
                  <tr>
                    <th style={head}>STT</th>
                    <th style={head}>Ngày</th>
                    <th style={head}>Thứ</th>
                    <th style={head}>Lớp</th>
                    <th style={head}>Giáo viên</th>
                    <th style={head}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {r.rows.length ? (
                    r.rows.map((x, n) => (
                      <tr key={`${x.date}-${n}`}>
                        <td style={cell}>{n + 1}</td>
                        <td style={cell}>{vd(x.date)}</td>
                        <td style={cell}>{DAYS[parseDate(x.date).getDay()]}</td>
                        <td style={cell}>{x.cls ? `${x.cls.subject}${x.cls.room ? ` · ${x.cls.room}` : ""}` : ""}</td>
                        <td style={cell}>{x.teacher?.name ?? ""}</td>
                        <td style={cell}>{STATUS_TEXT[x.status]}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td style={{ ...cell, color: "#666" }} colSpan={6}>
                        Chưa có buổi học nào được điểm danh{r.from ? " từ ngày đóng học phí" : ""}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div style={{ marginTop: 12 }}>
                <b>Tổng kết:</b> Có mặt <b>{r.counts.P}</b> · Học bù <b>{r.counts.B}</b> · Nghỉ có phép <b>{r.counts.L}</b> · Nghỉ không phép <b>{r.counts.A}</b>
              </div>
              <div>
                <b>Số buổi đã tính vào gói:</b> {r.charged} (có mặt, không phép, học bù) · <b>Số buổi còn lại:</b> {r.remaining}
              </div>
              <div style={{ fontSize: 12, color: "#666", marginTop: 6 }}>Nghỉ có phép không bị trừ buổi.</div>
            </div>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-border px-5 py-4 sm:flex-row sm:items-center">
          <Button onClick={() => onOpenChange(false)} className="sm:mr-auto">
            Đóng
          </Button>
          <Button onClick={() => setAll(!all)}>
            <History /> {all ? "Chỉ khóa hiện tại" : "Xem toàn bộ lịch sử"}
          </Button>
          <Button variant="default" onClick={() => docRef.current && printHtml(docRef.current.outerHTML, `Thong ke buoi hoc - ${noAccent(s.name)}`)}>
            <Printer /> In thống kê
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
