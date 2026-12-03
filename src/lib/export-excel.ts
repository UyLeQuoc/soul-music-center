/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Xuất Excel theo tables()/exportX() của app v5. SheetJS nạp lúc bấm để app nhẹ.
   Nhân viên (không phải quản trị viên) không có sheet lương, chi phí: "Chấm công GV", "Chi phí". */
import { MARK_CODE, STUDENT_STATUS, TEACHER_STATUS_LABEL } from "./constants"
import {
  classLevel,
  className,
  effectiveTeacherStatus,
  invoiceKind,
  live,
  rate,
  sessionPay,
  sessionTeacherId,
  sourceOf,
  staffShiftHours,
  studentNames,
  type Model,
} from "./domain"
import { DAYS, byName, today } from "./format"
import { checkOf } from "./staff-ops"

type Cell = string | number
type Sheet = [string, Cell[][]]

const r2 = (n: number) => Number(n.toFixed(2))
const h = (head: string[]): Cell[][] => [head]

export function buildSheets(m: Model, isAdmin: boolean): Sheet[] {
  const att: Cell[][] = [["Ngày", "Lớp", "Giáo viên", "GV", "Học viên", "Mã"]]
  const cc: Cell[][] = [["Ngày", "Giáo viên", "Lớp", "Loại", "Số giờ", "Đơn giá/giờ", "Thành tiền", "Phút trễ", "Trừ đi trễ", "Thực nhận"]]
  for (const k of m.attendanceKeys) {
    const [d, cid] = k.split("|")
    const c = m.cls(cid)
    if (!c) continue
    const e = effectiveTeacherStatus(m, d, cid)
    const t = m.teacher(sessionTeacherId(m, d, c))
    const ln = className(m, c)
    for (const [sid, v] of m.marks(d, cid)) {
      const s = m.student(sid)
      if (s) att.push([d, ln, t?.name ?? "", TEACHER_STATUS_LABEL[e] ?? "", s.name, MARK_CODE[v]])
    }
    const p = sessionPay(m, d, cid)
    if (p) {
      // Buổi chỉ có HV nghỉ không phép: GV nhận 50% (quy tắc v5). Số phút đặt tay: trả đúng số phút đó.
      const kind = (p.solo ? "Nhóm · 1 HV học → 1/1" : p.ty === "1" ? "1/1" : "Nhóm") + (p.e === "M" ? " (bù)" : "") + (p.half ? " (HV nghỉ KP · 50%)" : "") + (p.payMin != null ? ` (tính ${p.payMin} phút)` : "")
      cc.push([d, p.t.name, ln, kind, r2(p.h), p.rt, p.gross, p.lm, p.ded, p.gross - p.ded])
    }
  }
  for (const x of live(m.db.extraShifts)) {
    const t = m.teacher(x.teacher_id)
    if (!t) continue
    const rt = rate(t, x.kind)
    const hrs = Number(x.hours) || 0
    cc.push([x.shift_date, t.name, x.note || "Ca khác", x.kind === "1" ? "1/1" : "Nhóm", hrs, rt, hrs * rt, 0, 0, hrs * rt])
  }

  const staffById = new Map(m.db.staff.map((s) => [s.id, s]))
  const students = [...m.students].sort(byName)
  const classes = [...m.classes].sort((a, b) => (a.weekday + 6) % 7 - (b.weekday + 6) % 7 || a.start_time.localeCompare(b.start_time))
  const expenses = live(m.db.expenses).slice().sort((a, b) => a.expense_date.localeCompare(b.expense_date))
  const incomes = live(m.db.incomes ?? []).slice().sort((a, b) => a.income_date.localeCompare(b.income_date))
  const posts = live(m.db.posts).slice().sort((a, b) => a.post_date.localeCompare(b.post_date))

  const sheets: (Sheet | null)[] = [
    [
      "Học viên",
      h(["Họ tên", "SĐT", "Môn", "Trình độ", "Số buổi/gói", "Học phí/gói", "Còn lại", "Mã HV", "Phụ huynh", "Năm ĐK", "Nguồn", "Người giới thiệu", "Trạng thái"]).concat(
        students.map((s) => [
          s.name,
          s.phone,
          s.subject,
          s.level,
          s.package_sessions,
          s.package_fee,
          m.remaining.get(s.id) ?? 0,
          s.code,
          s.parent,
          s.reg_year ?? "",
          sourceOf(m, s),
          s.referrer ?? "",
          STUDENT_STATUS[s.status ?? ""] ?? "",
        ]),
      ),
    ],
    ["Giáo viên", h(["Họ tên", "SĐT", "Lương/giờ 1/1", "Lương/giờ nhóm"]).concat(m.teachers.map((t) => [t.name, t.phone, t.rate_1on1, t.rate_group]))],
    [
      "Lịch học",
      h(["Thứ", "Giờ", "Học viên", "Môn", "Phòng", "Giáo viên", "Trình độ", "Ghi chú"]).concat(
        classes.map((c) => [DAYS[c.weekday], `${c.start_time}–${c.end_time}`, studentNames(m, c), c.subject, c.room, m.teacher(c.teacher_id)?.name ?? "", classLevel(m, c), c.note]),
      ),
    ],
    ["Điểm danh", att],
    isAdmin ? ["Chi phí", h(["Ngày", "Khoản", "Số tiền", "Ghi chú"]).concat(expenses.map((x) => [x.expense_date, x.category, x.amount, x.note]))] : null,
    isAdmin ? ["Khoản thu", h(["Ngày", "Khoản thu", "Môn", "Số tiền", "Ghi chú"]).concat(incomes.map((x) => [x.income_date, x.category, x.subject, x.amount, x.note]))] : null,
    [
      "Bài đăng",
      h(["Ngày", "Nền tảng", "Hình thức", "Nội dung", "Link", "Người đăng", "Lượt xem", "Tương tác", "Liên hệ", "Chi phí"]).concat(
        posts.map((x) => [x.post_date, x.platform, x.format, x.title, x.link, x.posted_by, x.views, x.interactions, x.contacts, x.cost]),
      ),
    ],
    isAdmin ? ["Chấm công GV", cc] : null,
    [
      "Chấm công NV",
      h(["Ngày", "Nhân viên", "Chức vụ", "Ca", "Vào", "Ra", "Số giờ", "Check in", "Check out", "Phút trễ", "Phút về sớm", "Phút ở thêm", "Ghi chú"]).concat(
        live(m.db.staffShifts)
          .slice()
          .sort((a, b) => a.shift_date.localeCompare(b.shift_date))
          .map((x) => {
            const s = staffById.get(x.staff_id)
            const c = checkOf(x)
            return [x.shift_date, s?.name ?? "", s?.role ?? "", x.shift, x.start_time, x.end_time, r2(staffShiftHours(x.start_time, x.end_time)), c?.in ?? "", c?.out ?? "", c?.late ?? "", c?.early_min ?? "", c?.over ?? "", x.note]
          }),
      ),
    ],
    [
      "Tiềm năng",
      h(["Ngày", "Tên", "SĐT", "Phụ huynh", "Môn", "Nguồn", "Người tư vấn", "Trạng thái", "Hẹn", "Ghi chú"]).concat(
        live(m.db.leads).map((l) => [l.contact_date ?? "", l.name, l.phone, l.parent, l.subject, l.source ?? "", l.advisor, l.status, l.follow_up_date ?? "", l.note]),
      ),
    ],
    [
      "Học phí",
      h(["Ngày lập", "Học viên", "Môn", "Trình độ", "Số buổi", "Học phí gói", "Giảm %", "Giảm trừ", "Thành tiền", "Trạng thái", "Ngày thu", "Hình thức", "Người thu", "Loại phiếu", "Người lập", "Người tư vấn"]).concat(
        live(m.db.invoices).map((i) => {
          const s = m.student(i.student_id)
          return [
            i.issue_date,
            s?.name ?? "",
            s?.subject ?? "",
            s?.level ?? "",
            i.sessions,
            i.base_fee,
            i.discount_pct,
            i.deduction,
            i.amount,
            i.paid ? "Đã thu" : "Chưa thu",
            i.paid_date ?? "",
            i.method,
            i.collector,
            invoiceKind(i),
            i.maker || "Quản lý",
            i.advisor,
          ]
        }),
      ),
    ],
  ]
  return sheets.filter((x): x is Sheet => !!x)
}

export async function exportExcel(m: Model, isAdmin: boolean) {
  const XLSX = await import("xlsx")
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of buildSheets(m, isAdmin)) {
    const ws = XLSX.utils.aoa_to_sheet(rows)
    // Độ rộng cột theo chữ dài nhất (tối đa 40 ký tự) để mở ra đọc được ngay.
    ws["!cols"] = rows[0].map((_, ci) => ({ wch: Math.min(40, Math.max(6, ...rows.map((r) => String(r[ci] ?? "").length + 2))) }))
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  XLSX.writeFile(wb, `lop-nhac-${today()}.xlsx`)
}
