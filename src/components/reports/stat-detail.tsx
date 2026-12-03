/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Báo cáo: bấm một ô số liệu (Bài đăng MKT, Khách tiềm năng mới, Doanh thu, Lượt đi học…) để xem chi tiết
   các dòng tạo nên con số đó trong kỳ (Hoan 02/12/2026). */
import type { ReactNode } from "react"
import { Link } from "react-router"
import { ArrowUpRight, ExternalLink } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge, Subject } from "@/components/common"
import { DataTable } from "@/components/reports/data-table"
import { StudentLink } from "@/components/student-panel"
import { PlatformIcon } from "@/components/platform-icon"
import { MARK_CODE, STUDENT_STATUS, TEACHER_STATUS_LABEL } from "@/lib/constants"
import { className, joinsOf, onDate, effectiveTeacherStatus, invoiceKind, live, payReport, rangeStats, sessionTeacherId, type Model } from "@/lib/domain"
import { DAYS_SHORT, money, num, parseDate, vd, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow, Invoice, MarkStatus } from "@/lib/types"

export type StatKind = "posts" | "leads" | "new" | "revenue" | "paid" | "owe" | "held" | "present" | "absent" | "low" | "status" | "late"

const TITLE: Record<StatKind, string> = {
  posts: "Bài đăng MKT",
  leads: "Khách tiềm năng mới",
  new: "Học viên đăng ký mới",
  revenue: "Doanh thu",
  paid: "Đã đóng học phí",
  owe: "Nợ học phí",
  held: "Buổi học đã dạy",
  present: "Lượt đi học",
  absent: "Lượt nghỉ học",
  low: "Sắp hết buổi",
  status: "Bảo lưu / nghỉ hẳn",
  late: "GV đi trễ",
}
const inR = (d: string | null | undefined, a: string, b: string) => !!d && d >= a && d <= b
/** Link mở Điểm danh đúng ngày, đúng lớp (học bù học chung thì mở lớp chủ). */
export function classHref(m: Model, d: string, c: ClassRow) {
  const host = joinsOf(c) ? m.cls(joinsOf(c)) : undefined
  const id = host && !host.is_makeup ? host.id : c.id
  return `/diem-danh?ngay=${d}&lop=${id}`
}
/** Ô "Mở lớp" trong bảng chi tiết. */
export function OpenClass({ to, label = "Mở lớp" }: { to: string; label?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap text-primary hover:underline" onClick={(e) => e.stopPropagation()}>
      {label} <ArrowUpRight className="size-3.5" aria-hidden />
    </Link>
  )
}
const day = (d: string) => `${DAYS_SHORT[parseDate(d).getDay()]} ${vdShort(d)}`

function Total({ children }: { children: ReactNode }) {
  return <p className="px-4 pb-1 text-sm text-muted sm:px-5">{children}</p>
}

function Invoices({ list, dateOf, empty }: { list: Invoice[]; dateOf: (i: Invoice) => string | null; empty: string }) {
  const m = useM()
  const rows = [...list].sort((x, y) => (dateOf(y) ?? "").localeCompare(dateOf(x) ?? ""))
  const sum = rows.reduce((a, i) => a + (Number(i.amount) || 0), 0)
  return (
    <>
      <Total>
        {rows.length} phiếu · tổng <span className="font-semibold text-foreground tabular-nums">{money(sum)}</span>
      </Total>
      <DataTable
        rows={rows}
        rowKey={(i) => i.id}
        empty={empty}
        cols={[
          { key: "d", head: "Ngày", cell: (i) => (dateOf(i) ? vd(dateOf(i)) : "—"), className: "whitespace-nowrap tabular-nums" },
          { key: "s", head: "Học viên", cell: (i) => (m.student(i.student_id) ? <StudentLink id={i.student_id} avatar={24} className="text-sm" /> : <span className="text-muted">(đã xoá)</span>) },
          { key: "m", head: "Môn", cell: (i) => <Subject name={m.student(i.student_id)?.subject ?? ""} /> },
          { key: "k", head: "Loại", cell: (i) => <Badge tone={i.kind === "new" ? "success" : "neutral"}>{invoiceKind(i)}</Badge> },
          { key: "a", head: "Số tiền", cell: (i) => money(i.amount), align: "right", className: "whitespace-nowrap" },
          { key: "p", head: "Thu / tư vấn", cell: (i) => <span className="text-muted">{[i.paid ? `${i.method || ""} · ${i.collector || "—"}` : "Chưa thu", i.advisor ? `TV: ${i.advisor}` : ""].filter(Boolean).join(" · ")}</span> },
        ]}
        mobile={(i) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{m.student(i.student_id)?.name ?? "(đã xoá)"}</p>
              <p className="text-xs text-muted tabular-nums">
                {dateOf(i) ? vd(dateOf(i)) : "—"} · {invoiceKind(i)} · {i.paid ? i.collector || "đã thu" : "chưa thu"}
              </p>
            </div>
            <span className="shrink-0 text-sm font-medium tabular-nums">{money(i.amount)}</span>
          </div>
        )}
      />
    </>
  )
}

/** Theo học viên: lượt có mặt / nghỉ trong kỳ, kèm các ngày. */
function MarksByStudent({ a, b, want }: { a: string; b: string; want: MarkStatus[] }) {
  const m = useM()
  const by = new Map<string, { n: Record<MarkStatus, number>; days: { d: string; v: MarkStatus; cid: string }[] }>()
  for (const x of m.db.marks) {
    if (!inR(x.session_date, a, b) || !want.includes(x.status) || !m.student(x.student_id)) continue
    const o = by.get(x.student_id) ?? { n: { P: 0, L: 0, A: 0, B: 0 }, days: [] }
    o.n[x.status]++
    o.days.push({ d: x.session_date, v: x.status, cid: x.class_id })
    by.set(x.student_id, o)
  }
  const rows = [...by.entries()].map(([id, o]) => ({ id, ...o, total: want.reduce((t, k) => t + o.n[k], 0) })).sort((x, y) => y.total - x.total || (m.student(x.id)?.name ?? "").localeCompare(m.student(y.id)?.name ?? "", "vi"))
  const absentView = want.includes("L")
  return (
    <>
      <Total>
        {rows.length} học viên · {rows.reduce((t, r) => t + r.total, 0)} lượt
      </Total>
      <DataTable
        rows={rows}
        rowKey={(r) => r.id}
        empty="Kỳ này chưa có lượt nào."
        detail={(r) => (
          <ul className="flex flex-col gap-1 pt-2 text-sm">
            {r.days
              .sort((x, y) => y.d.localeCompare(x.d))
              .map((x, i) => {
                const c = m.cls(x.cid)
                return (
                  <li key={i} className="flex items-center gap-3 tabular-nums">
                    <span className="w-20 shrink-0">{day(x.d)}</span>
                    <span className="min-w-0 flex-1 truncate text-muted">
                      {c ? `${c.start_time} · ${c.subject} · ${m.teacher(sessionTeacherId(m, x.d, c))?.name ?? ""}` : "Lớp đã xoá"}
                    </span>
                    <Badge tone={x.v === "A" ? "danger" : x.v === "L" ? "warning" : "success"}>{x.v === "P" ? "Có mặt" : x.v === "B" ? "Học bù" : x.v === "L" ? "Phép" : "Không phép"}</Badge>
                    {c ? <OpenClass to={classHref(m, x.d, c)} /> : null}
                  </li>
                )
              })}
          </ul>
        )}
        detailLabel="Xem từng ngày"
        cols={[
          { key: "s", head: "Học viên", cell: (r) => <StudentLink id={r.id} avatar={24} className="text-sm" /> },
          { key: "m", head: "Môn", cell: (r) => <Subject name={m.student(r.id)?.subject ?? ""} /> },
          ...(absentView
            ? [
                { key: "l", head: "Phép", cell: (r: (typeof rows)[number]) => r.n.L, align: "right" as const },
                { key: "a", head: "Không phép", cell: (r: (typeof rows)[number]) => (r.n.A ? <span className="text-[var(--error-strong)]">{r.n.A}</span> : 0), align: "right" as const },
              ]
            : [
                { key: "p", head: "Có mặt", cell: (r: (typeof rows)[number]) => r.n.P, align: "right" as const },
                { key: "b", head: "Học bù", cell: (r: (typeof rows)[number]) => r.n.B, align: "right" as const },
              ]),
          { key: "c", head: "Còn lại", cell: (r) => `${m.remaining.get(r.id) ?? 0} buổi`, align: "right", className: "whitespace-nowrap" },
        ]}
        mobile={(r) => (
          <div className="flex items-center justify-between gap-3">
            <span className="truncate text-sm font-medium">{m.student(r.id)?.name}</span>
            <span className="shrink-0 text-xs text-muted tabular-nums">{absentView ? `phép ${r.n.L} · KP ${r.n.A}` : `có mặt ${r.n.P} · bù ${r.n.B}`}</span>
          </div>
        )}
      />
    </>
  )
}

function Held({ a, b }: { a: string; b: string }) {
  const m = useM()
  const rows = m.attendanceKeys
    .map((k) => k.split("|"))
    .filter(([d, cid]) => inR(d, a, b) && m.cls(cid))
    .map(([d, cid]) => ({ d, c: onDate(m, d, m.cls(cid)!), e: effectiveTeacherStatus(m, d, cid) }))
    .filter((r) => r.e === "P" || r.e === "M" || r.e === "A")
    .sort((x, y) => y.d.localeCompare(x.d) || x.c.start_time.localeCompare(y.c.start_time))
  return (
    <>
      <Total>
        {rows.filter((r) => r.e !== "A").length} buổi đã dạy{rows.some((r) => r.e === "A") ? ` · GV vắng ${rows.filter((r) => r.e === "A").length}` : ""}
      </Total>
      <DataTable
        rows={rows}
        rowKey={(r) => `${r.d}|${r.c.id}`}
        empty="Kỳ này chưa có buổi nào được điểm danh."
        cols={[
          { key: "d", head: "Ngày", cell: (r) => day(r.d), className: "whitespace-nowrap tabular-nums" },
          { key: "t", head: "Giờ", cell: (r) => `${r.c.start_time}–${r.c.end_time}`, className: "whitespace-nowrap tabular-nums" },
          { key: "c", head: "Lớp", cell: (r) => <span className="line-clamp-1">{className(m, r.c)}</span> },
          { key: "g", head: "Giáo viên", cell: (r) => m.teacher(sessionTeacherId(m, r.d, r.c))?.name ?? "—", className: "whitespace-nowrap" },
          { key: "e", head: "GV", cell: (r) => <Badge tone={r.e === "A" ? "danger" : r.e === "M" ? "primary" : "success"}>{TEACHER_STATUS_LABEL[r.e]}</Badge> },
          {
            key: "hv",
            head: "Học viên",
            cell: (r) => {
              const mk = [...m.marks(r.d, r.c.id).values()]
              return <span className="text-muted tabular-nums">{mk.map((v) => MARK_CODE[v]).join(" ") || "—"}</span>
            },
          },
          { key: "o", head: <span className="sr-only">Mở</span>, cell: (r) => <OpenClass to={classHref(m, r.d, r.c)} />, align: "right" },
        ]}
        mobile={(r) => (
          <div className="min-w-0">
            <p className="flex justify-between gap-2 text-sm">
              <span className="truncate">{className(m, r.c)}</span>
              <span className="shrink-0 text-xs text-muted tabular-nums">
                {day(r.d)} · {r.c.start_time}
              </span>
            </p>
            <p className="flex items-center justify-between gap-2 text-xs text-muted">
              <span>
                {m.teacher(sessionTeacherId(m, r.d, r.c))?.name ?? "—"} · {TEACHER_STATUS_LABEL[r.e]}
              </span>
              <OpenClass to={classHref(m, r.d, r.c)} />
            </p>
          </div>
        )}
      />
    </>
  )
}

function Body({ kind, a, b }: { kind: StatKind; a: string; b: string }) {
  const m = useM()
  const st = rangeStats(m, a, b)
  switch (kind) {
    case "posts": {
      const rows = live(m.db.posts).filter((x) => inR(x.post_date, a, b)).sort((x, y) => y.post_date.localeCompare(x.post_date))
      return (
        <DataTable
          rows={rows}
          rowKey={(x) => x.id}
          empty="Chưa có bài đăng trong kỳ."
          cols={[
            { key: "d", head: "Ngày", cell: (x) => vd(x.post_date), className: "whitespace-nowrap tabular-nums" },
            { key: "p", head: "Nền tảng", cell: (x) => <span className="inline-flex items-center gap-1.5"><PlatformIcon name={x.platform} />{x.platform}</span>, className: "whitespace-nowrap" },
            { key: "t", head: "Nội dung", cell: (x) => (x.link ? <a href={x.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{x.title || "Mở bài"} <ExternalLink className="size-3" aria-hidden /></a> : x.title || "—") },
            { key: "w", head: "Người đăng", cell: (x) => x.posted_by || "—" },
            { key: "v", head: "Xem / tương tác / liên hệ", cell: (x) => `${num(x.views)} / ${num(x.interactions)} / ${num(x.contacts)}`, align: "right", className: "whitespace-nowrap tabular-nums" },
          ]}
          mobile={(x) => (
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{x.title || x.platform}</p>
              <p className="text-xs text-muted tabular-nums">
                {vd(x.post_date)} · {x.platform} · {x.posted_by || "—"} · {num(x.views)} lượt xem
              </p>
            </div>
          )}
        />
      )
    }
    case "leads": {
      const rows = live(m.db.leads).filter((l) => inR(l.contact_date, a, b)).sort((x, y) => (y.contact_date ?? "").localeCompare(x.contact_date ?? ""))
      return (
        <>
          <Total>
            {rows.length} khách · thành công {rows.filter((l) => l.status === "Thành công").length}
          </Total>
          <DataTable
            rows={rows}
            rowKey={(l) => l.id}
            empty="Kỳ này chưa có khách mới."
            cols={[
              { key: "d", head: "Ngày liên hệ", cell: (l) => vd(l.contact_date), className: "whitespace-nowrap tabular-nums" },
              { key: "n", head: "Khách", cell: (l) => <Link to={`/tiem-nang?q=${encodeURIComponent(l.name)}`} className="font-medium hover:underline">{l.name}</Link> },
              { key: "m", head: "Môn", cell: (l) => (l.subject ? <Subject name={l.subject} /> : "—") },
              { key: "s", head: "Nguồn", cell: (l) => l.source || "—" },
              { key: "a", head: "Tư vấn", cell: (l) => l.advisor || "—" },
              { key: "t", head: "Trạng thái", cell: (l) => <Badge tone={l.status === "Thành công" ? "success" : l.status === "Không thành công" ? "danger" : l.status === "Chưa phản hồi" ? "warning" : "neutral"}>{l.status}</Badge> },
            ]}
            mobile={(l) => (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{l.name}</p>
                  <p className="text-xs text-muted">
                    {vd(l.contact_date)} · {l.subject || "—"} · {l.source || "—"}
                  </p>
                </div>
                <Badge>{l.status}</Badge>
              </div>
            )}
          />
        </>
      )
    }
    case "new":
      return <Invoices list={live(m.db.invoices).filter((i) => i.kind === "new" && inR(i.issue_date, a, b) && m.student(i.student_id))} dateOf={(i) => i.issue_date} empty="Kỳ này chưa có phiếu Đăng ký mới." />
    case "revenue":
    case "paid":
      return <Invoices list={st.paid} dateOf={(i) => i.paid_date} empty="Kỳ này chưa thu phiếu nào." />
    case "owe":
      return <Invoices list={st.owe} dateOf={(i) => i.issue_date} empty="Không có phiếu chờ thu." />
    case "held":
      return <Held a={a} b={b} />
    case "present":
      return <MarksByStudent a={a} b={b} want={["P", "B"]} />
    case "absent":
      return <MarksByStudent a={a} b={b} want={["L", "A"]} />
    case "low": {
      const unpaid = new Set(live(m.db.invoices).filter((i) => !i.paid).map((i) => i.student_id))
      const rows = [...st.low].sort((x, y) => (m.remaining.get(x.id) ?? 0) - (m.remaining.get(y.id) ?? 0) || x.name.localeCompare(y.name, "vi"))
      return (
        <DataTable
          rows={rows}
          rowKey={(s) => s.id}
          empty="Không có học viên sắp hết buổi."
          cols={[
            { key: "n", head: "Học viên", cell: (s) => <StudentLink id={s.id} avatar={24} className="text-sm" /> },
            { key: "m", head: "Môn", cell: (s) => <Subject name={s.subject} /> },
            { key: "r", head: "Còn lại", cell: (s) => <span className={(m.remaining.get(s.id) ?? 0) <= 0 ? "font-medium text-[var(--error-strong)]" : "text-[var(--warning)]"}>{m.remaining.get(s.id) ?? 0} buổi</span>, align: "right", className: "whitespace-nowrap" },
            { key: "p", head: "Phiếu báo", cell: (s) => (unpaid.has(s.id) ? <Badge tone="warning">Đã báo, chờ thu</Badge> : <Badge tone="danger">Chưa báo</Badge>) },
            { key: "ph", head: "SĐT", cell: (s) => s.phone || "—", className: "whitespace-nowrap tabular-nums" },
          ]}
          mobile={(s) => (
            <div className="flex items-center justify-between gap-3">
              <span className="truncate text-sm font-medium">{s.name}</span>
              <span className="shrink-0 text-xs text-muted">
                còn {m.remaining.get(s.id) ?? 0} buổi · {unpaid.has(s.id) ? "đã báo" : "chưa báo"}
              </span>
            </div>
          )}
        />
      )
    }
    case "status": {
      const rows = m.students.filter((s) => s.status).sort((x, y) => (y.status_date ?? "").localeCompare(x.status_date ?? ""))
      return (
        <DataTable
          rows={rows}
          rowKey={(s) => s.id}
          empty="Không có học viên bảo lưu hay nghỉ."
          cols={[
            { key: "n", head: "Học viên", cell: (s) => <StudentLink id={s.id} avatar={24} className="text-sm" /> },
            { key: "m", head: "Môn", cell: (s) => <Subject name={s.subject} /> },
            { key: "s", head: "Trạng thái", cell: (s) => <Badge tone={s.status === "hold" ? "warning" : "danger"}>{STUDENT_STATUS[s.status]}</Badge> },
            { key: "d", head: "Từ ngày", cell: (s) => (s.status_date ? vd(s.status_date) : "—"), className: "whitespace-nowrap tabular-nums" },
            { key: "u", head: "Bảo lưu tới", cell: (s) => (s.hold_until ? vd(s.hold_until) : "—"), className: "whitespace-nowrap tabular-nums" },
            { key: "g", head: "Ghi chú", cell: (s) => <span className="line-clamp-1 text-muted">{s.status_note || "—"}</span> },
          ]}
          mobile={(s) => (
            <div className="flex items-center justify-between gap-3">
              <span className="truncate text-sm font-medium">{s.name}</span>
              <span className="shrink-0 text-xs text-muted">
                {STUDENT_STATUS[s.status]} · {s.status_date ? vd(s.status_date) : ""}
              </span>
            </div>
          )}
        />
      )
    }
    case "late": {
      const rows = payReport(m, a, b).late
      return (
        <DataTable
          rows={rows}
          rowKey={(r, i) => `${r.date}-${i}`}
          empty="Kỳ này chưa có lượt đi trễ nào."
          cols={[
            { key: "d", head: "Ngày", cell: (r) => vd(r.date), className: "whitespace-nowrap tabular-nums" },
            { key: "t", head: "Giáo viên", cell: (r) => <span className="font-medium">{r.teacher}</span> },
            { key: "c", head: "Lớp", cell: (r) => <span className="line-clamp-1">{r.cls}</span> },
            { key: "f", head: "Giờ học / đến", cell: (r) => `${r.from} / ${r.arrival || "—"}`, className: "whitespace-nowrap tabular-nums" },
            { key: "m", head: "Trễ", cell: (r) => `${r.minutes} phút`, align: "right" },
            { key: "x", head: "Trừ", cell: (r) => (r.deduct ? `-${money(r.deduct)}` : "0 đ"), align: "right" },
          ]}
          mobile={(r) => (
            <p className="text-sm">
              {r.teacher} · {vd(r.date)} · trễ {r.minutes} phút
            </p>
          )}
        />
      )
    }
  }
}

export function StatDetail({ kind, a, b, label, onClose }: { kind: StatKind | null; a: string; b: string; label: string; onClose: () => void }) {
  return (
    <Dialog open={!!kind} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 p-0 sm:max-w-4xl">
        <DialogHeader className="border-b border-border px-5 pt-5 pb-4">
          <DialogTitle className="text-base font-semibold">{kind ? TITLE[kind] : ""}</DialogTitle>
          <DialogDescription>{kind === "owe" || kind === "low" || kind === "status" ? "Hiện tại (không theo kỳ)" : label}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto py-3">{kind ? <Body kind={kind} a={a} b={b} /> : null}</div>
      </DialogContent>
    </Dialog>
  )
}

