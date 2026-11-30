/* Xuất Excel 8 sheet — chuyển từ tables()/exportX() của app cũ. SheetJS nạp lúc bấm để app nhẹ. */
import { MARK_CODE, TEACHER_STATUS_LABEL } from "./constants"
import {
  classHours,
  className,
  classType,
  effectiveTeacherStatus,
  invoiceKind,
  lateDeduction,
  lateMinutes,
  live,
  rate,
  sessionTeacherId,
  studentNames,
  type Model,
} from "./domain"
import { DAYS, byName, timeToMin, today } from "./format"

type Cell = string | number
type Sheet = [string, Cell[][]]

const shiftHours = (from: string, to: string) => {
  const f = timeToMin(from) ?? 0
  const t = timeToMin(to) ?? 0
  const h = (t - f) / 60
  return h < 0 ? h + 24 : h
}
const r2 = (n: number) => Number(n.toFixed(2))
const h = (head: string[]): Cell[][] => [head]

export function buildSheets(m: Model): Sheet[] {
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
    if (t && (e === "P" || e === "M")) {
      const ty = classType(c)
      const h = classHours(c)
      const rt = rate(t, ty)
      const lm = lateMinutes(m.session(d, cid), c)
      const dd = lateDeduction(m.settings, lm, t, ty)
      cc.push([d, t.name, ln, (ty === "1" ? "1/1" : "Nhóm") + (e === "M" ? " (bù)" : ""), h, rt, h * rt, lm, dd, h * rt - dd])
    }
  }
  for (const x of live(m.db.extraShifts)) {
    const t = m.teacher(x.teacher_id)
    if (!t) continue
    const rt = rate(t, x.kind)
    const h = Number(x.hours) || 0
    cc.push([x.shift_date, t.name, x.note || "Ca khác", x.kind === "1" ? "1/1" : "Nhóm", h, rt, h * rt, 0, 0, h * rt])
  }

  const staffById = new Map(m.db.staff.map((s) => [s.id, s]))
  const students = [...m.students].sort(byName)
  const classes = [...m.classes].sort((a, b) => (a.weekday + 6) % 7 - (b.weekday + 6) % 7 || a.start_time.localeCompare(b.start_time))

  return [
    [
      "Học viên",
      h(["Họ tên", "SĐT", "Môn", "Trình độ", "Số buổi/gói", "Học phí/gói", "Còn lại", "Mã HV", "Phụ huynh", "Năm ĐK"]).concat(
        students.map((s) => [s.name, s.phone, s.subject, s.level, s.package_sessions, s.package_fee, m.remaining.get(s.id) ?? 0, s.code, s.parent, s.reg_year ?? ""]),
      ),
    ],
    ["Giáo viên", h(["Họ tên", "SĐT", "Lương/giờ 1/1", "Lương/giờ nhóm"]).concat(m.teachers.map((t) => [t.name, t.phone, t.rate_1on1, t.rate_group]))],
    [
      "Lịch học",
      h(["Thứ", "Giờ", "Học viên", "Môn", "Phòng", "Giáo viên", "Trình độ", "Ghi chú"]).concat(
        classes.map((c) => [DAYS[c.weekday], `${c.start_time}–${c.end_time}`, studentNames(m, c), c.subject, c.room, m.teacher(c.teacher_id)?.name ?? "", c.level, c.note]),
      ),
    ],
    ["Điểm danh", att],
    ["Chấm công GV", cc],
    [
      "Chấm công NV",
      h(["Ngày", "Nhân viên", "Chức vụ", "Ca", "Vào", "Ra", "Số giờ", "Ghi chú"]).concat(
        live(m.db.staffShifts)
          .slice()
          .sort((a, b) => a.shift_date.localeCompare(b.shift_date))
          .map((x) => {
            const s = staffById.get(x.staff_id)
            return [x.shift_date, s?.name ?? "", s?.role ?? "", x.shift, x.start_time, x.end_time, r2(shiftHours(x.start_time, x.end_time)), x.note]
          }),
      ),
    ],
    [
      "Tiềm năng",
      h(["Ngày", "Tên", "SĐT", "Phụ huynh", "Môn", "Người tư vấn", "Trạng thái", "Hẹn", "Ghi chú"]).concat(
        live(m.db.leads).map((l) => [l.contact_date ?? "", l.name, l.phone, l.parent, l.subject, l.advisor, l.status, l.follow_up_date ?? "", l.note]),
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
}

export async function exportExcel(m: Model) {
  const XLSX = await import("xlsx")
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of buildSheets(m)) {
    const ws = XLSX.utils.aoa_to_sheet(rows)
    // Độ rộng cột theo chữ dài nhất (tối đa 40 ký tự) để mở ra đọc được ngay.
    ws["!cols"] = rows[0].map((_, ci) => ({ wch: Math.min(40, Math.max(6, ...rows.map((r) => String(r[ci] ?? "").length + 2))) }))
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  XLSX.writeFile(wb, `lop-nhac-${today()}.xlsx`)
}
