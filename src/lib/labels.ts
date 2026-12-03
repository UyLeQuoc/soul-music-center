/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Tên tiếng Việt cho bảng, trường và cách gọi tên một dòng — dùng ở Thùng rác và Lịch sử thay đổi. */
import type { Model } from "./domain"
import { DAYS, money, vd } from "./format"
import type { Role } from "./types"

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Quản trị viên",
  branch_admin: "Quản trị chi nhánh",
  manager: "Quản lý",
  staff: "Nhân viên",
  teacher: "Giáo viên",
}

export const TABLE_LABEL: Record<string, string> = {
  students: "Học viên",
  teachers: "Giáo viên",
  staff: "Nhân viên",
  leads: "Tiềm năng",
  classes: "Buổi học",
  invoices: "Phiếu học phí",
  extra_shifts: "Ca làm khác",
  staff_shifts: "Ca nhân viên",
  attendance_sessions: "Buổi điểm danh",
  attendance_marks: "Điểm danh",
  settings: "Cài đặt",
  posts: "Bài đăng",
  expenses: "Chi phí",
  incomes: "Khoản thu",
  staff_rates: "Lương/giờ nhân viên",
}

export const FIELD_LABEL: Record<string, string> = {
  name: "Họ tên",
  phone: "SĐT",
  parent: "Phụ huynh",
  subject: "Môn",
  level: "Trình độ",
  package_sessions: "Số buổi/gói",
  package_fee: "Học phí gói",
  opening_balance: "Buổi còn (nhập ban đầu)",
  code: "Mã HV",
  reg_year: "Năm đăng ký",
  rate_1on1: "Lương/giờ 1/1",
  rate_group: "Lương/giờ nhóm",
  role: "Chức vụ",
  seq: "STT",
  status: "Trạng thái",
  advisor: "Người tư vấn",
  contact_date: "Ngày liên hệ",
  follow_up_date: "Hẹn",
  note: "Ghi chú",
  converted: "Đã thành học viên",
  student_ids: "Học viên",
  teacher_id: "Giáo viên",
  weekday: "Thứ",
  start_time: "Từ",
  end_time: "Đến",
  room: "Phòng",
  is_full: "Full slot",
  teacher_status: "Điểm danh GV",
  arrival_time: "Giờ GV đến",
  student_id: "Học viên",
  issue_date: "Ngày lập",
  kind: "Loại",
  sessions: "Số buổi",
  base_fee: "Học phí gói",
  discount_pct: "Giảm %",
  deduction: "Giảm trừ",
  amount: "Số tiền",
  paid: "Đã thu",
  paid_date: "Ngày thu",
  method: "Hình thức",
  collector: "Người thu",
  maker: "Người lập",
  shift_date: "Ngày",
  hours: "Số giờ",
  shift: "Ca",
  staff_id: "Nhân viên",
  center_name: "Tên trung tâm",
  address: "Địa chỉ",
  default_maker: "Người lập phiếu mặc định",
  late_grace_min: "Miễn trừ đi trễ (phút)",
  late_penalty_pct: "Hệ số trừ đi trễ (%)",
  bank_code: "Ngân hàng",
  bank_account: "Số tài khoản",
  bank_holder: "Chủ tài khoản",
  status_date: "Ngày đổi trạng thái",
  hold_until: "Bảo lưu đến",
  status_note: "Ghi chú trạng thái",
  source: "Nguồn",
  post_date: "Ngày đăng",
  platform: "Nền tảng",
  format: "Hình thức",
  title: "Nội dung",
  link: "Link",
  posted_by: "Người đăng",
  views: "Lượt xem",
  interactions: "Tương tác",
  contacts: "Liên hệ",
  cost: "Chi phí",
  expense_date: "Ngày chi",
  category: "Khoản",
  income_date: "Ngày thu",
  referrer: "Người giới thiệu",
  hourly_rate: "Lương/giờ",
}

const MARK = { P: "Có mặt", L: "Phép", A: "Không phép", B: "Học bù" } as Record<string, string>
const TSTAT = { "": "Tự động", P: "Có dạy", M: "Dạy bù", A: "Vắng" } as Record<string, string>
export const HIDDEN_FIELDS = new Set(["id", "meta", "created_at", "created_by", "updated_at", "updated_by", "deleted_at", "deleted_by", "code_manual", "lead_id", "converted_date", "extra"])

type Row = Record<string, unknown>

/** Gọi tên một dòng cho người đọc: "Khánh Ngân", "Phiếu 2.600.000 đ · Kim Ngân", "Piano 1/1 · Thứ 3 17:30"… */
export function rowLabel(m: Model, table: string, r: Row | null | undefined): string {
  if (!r) return ""
  const st = (id: unknown) => m.student(String(id ?? ""))?.name ?? ""
  switch (table) {
    case "students":
    case "teachers":
    case "staff":
    case "leads":
      return String(r.name ?? "")
    case "classes":
      return `${r.subject} · ${DAYS[Number(r.weekday)] ?? ""} ${r.start_time}${(r.student_ids as string[] | undefined)?.length ? ` · ${(r.student_ids as string[]).map(st).filter(Boolean).join(", ")}` : ""}`
    case "invoices":
      return `${money(Number(r.amount))} · ${st(r.student_id)}`
    case "attendance_marks":
      return `${st(r.student_id)} · ${vd(String(r.session_date))}`
    case "attendance_sessions": {
      const c = m.cls(String(r.class_id))
      return `${c ? `${c.subject} ${c.start_time}` : "Buổi học"} · ${vd(String(r.session_date))}`
    }
    case "extra_shifts":
      return `${m.teacher(String(r.teacher_id))?.name ?? ""} · ${vd(String(r.shift_date))}`
    case "staff_shifts":
      return `${m.db.staff.find((s) => s.id === r.staff_id)?.name ?? ""} · ${r.shift} ${vd(String(r.shift_date))}`
    case "settings":
      return "Cài đặt trung tâm"
    case "posts":
      return `${r.platform} · ${r.title || vd(String(r.post_date))}`
    case "expenses":
      return `${r.category} · ${money(Number(r.amount))} · ${vd(String(r.expense_date))}`
    case "incomes":
      return `${r.category} · ${money(Number(r.amount))} · ${vd(String(r.income_date))}`
    case "staff_rates":
      return m.db.staff.find((s) => s.id === r.staff_id)?.name ?? ""
    default:
      return String(r.id ?? "")
  }
}

/** Giá trị một trường cho người đọc. */
export function fieldValue(m: Model, key: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—"
  switch (key) {
    case "teacher_id":
      return m.teacher(String(v))?.name ?? "—"
    case "student_id":
      return m.student(String(v))?.name ?? "—"
    case "staff_id":
      return m.db.staff.find((s) => s.id === v)?.name ?? "—"
    case "student_ids":
      return (v as string[]).map((i) => m.student(i)?.name ?? "?").join(", ") || "—"
    case "weekday":
      return DAYS[Number(v)] ?? String(v)
    case "status":
      return MARK[String(v)] ?? ({ hold: "Bảo lưu", left: "Nghỉ học" } as Record<string, string>)[String(v)] ?? String(v)
    case "teacher_status":
      return TSTAT[String(v)] ?? String(v)
    case "kind":
      return v === "new" ? "Đăng ký mới" : v === "renew" ? "Gia hạn" : v === "1" ? "1/1" : v === "g" ? "Nhóm" : String(v)
    case "package_fee":
    case "base_fee":
    case "deduction":
    case "amount":
    case "rate_1on1":
    case "rate_group":
    case "cost":
    case "hourly_rate":
      return money(Number(v))
    default:
      if (typeof v === "boolean") return v ? "Có" : "Không"
      if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return vd(v)
      return String(v)
  }
}
