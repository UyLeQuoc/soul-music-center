/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
export type Role = "admin" | "branch_admin" | "manager" | "staff" | "teacher"

export interface Profile {
  id: string
  email: string
  full_name: string
  role: Role
  active: boolean
  created_at: string
  /** Chi nhánh được vào (quản trị viên vào tất cả) */
  branch_ids: string[]
  /** Giáo viên gắn với tài khoản (khi role = "teacher") */
  teacher_id?: string | null
}

export interface Branch {
  id: string
  name: string
  address: string
  sort: number
  active: boolean
}

export interface Settings {
  branch_id: string
  center_name: string
  address: string
  default_maker: string
  late_grace_min: number
  late_penalty_pct: number
  bank_code: string
  bank_account: string
  bank_holder: string
  extra: Record<string, unknown>
  updated_at?: string | null
}

export interface RowMeta {
  meta: Record<string, unknown>
  created_at?: string | null
  created_by?: string | null
  updated_at?: string | null
  updated_by?: string | null
}

export interface SoftRow extends RowMeta {
  id: string
  branch_id?: string
  deleted_at?: string | null
  deleted_by?: string | null
}

export interface Teacher extends SoftRow {
  name: string
  phone: string
  rate_1on1: number
  rate_group: number
}

export interface Staff extends SoftRow {
  name: string
  phone: string
  role: string
}

export interface Lead extends SoftRow {
  seq: string
  name: string
  phone: string
  parent: string
  subject: string
  status: string
  advisor: string
  contact_date: string | null
  follow_up_date: string | null
  note: string
  converted: boolean
  converted_date: string | null
  source: string
}

export interface Student extends SoftRow {
  name: string
  phone: string
  parent: string
  subject: string
  level: string
  package_sessions: number
  package_fee: number
  opening_balance: number
  code: string
  code_manual: boolean
  reg_year: number | null
  lead_id: string | null
  /** '' đang học · 'hold' bảo lưu · 'left' nghỉ hẳn */
  status: "" | "hold" | "left"
  status_date: string | null
  hold_until: string | null
  status_note: string
  /** Lớp đang học lúc bảo lưu / nghỉ, để xếp lại khi quay lại */
  held_class_ids: string[]
  /** GV dạy học viên lúc bảo lưu / nghỉ, để đánh giá giữ chân */
  left_teacher_ids: string[]
  source: string
  /** Người giới thiệu (học viên, phụ huynh, người quen…), nếu có */
  referrer: string
}

export interface ClassRow extends SoftRow {
  subject: string
  student_ids: string[]
  teacher_id: string | null
  weekday: number
  start_time: string
  end_time: string
  room: string
  level: string
  note: string
  is_full: boolean
  /** Lịch học bù: chỉ hiện đúng ngày makeup_date, học xong thì rời khỏi lịch */
  is_makeup: boolean
  makeup_date: string | null
}

/** Trạng thái GV của buổi: '' chưa · P có dạy · M dạy bù · A vắng */
export type TeacherStatus = "" | "P" | "M" | "A"
/** Trạng thái HV: P có mặt · L phép · A không phép · B học bù */
export type MarkStatus = "P" | "L" | "A" | "B"

export interface AttendanceSession extends RowMeta {
  session_date: string
  class_id: string
  teacher_id: string | null
  teacher_status: TeacherStatus
  arrival_time: string
}

export interface AttendanceMark {
  session_date: string
  class_id: string
  student_id: string
  status: MarkStatus
  branch_id?: string
  updated_at?: string | null
  updated_by?: string | null
}

export interface Invoice extends SoftRow {
  student_id: string
  issue_date: string
  kind: "new" | "renew"
  sessions: number
  base_fee: number
  discount_pct: number
  deduction: number
  amount: number
  paid: boolean
  paid_date: string | null
  method: string
  collector: string
  maker: string
  advisor: string
  note: string
}

export interface ExtraShift extends SoftRow {
  shift_date: string
  teacher_id: string
  kind: "1" | "g"
  hours: number
  note: string
}

export interface StaffShift extends SoftRow {
  staff_id: string
  shift_date: string
  shift: string
  start_time: string
  end_time: string
  note: string
}

export interface Post extends SoftRow {
  post_date: string
  platform: string
  format: string
  title: string
  link: string
  posted_by: string
  views: number
  interactions: number
  contacts: number
  cost: number
  stats_updated_at: string | null
  stats_error: string
  stats_history: { t: string; v: number; i: number }[]
}

/** Chỉ quản trị viên đọc được (RLS). Nhân viên nạp ra mảng rỗng. */
export interface Expense extends SoftRow {
  expense_date: string
  category: string
  amount: number
  note: string
}

/** Khoản thu ngoài phiếu học phí (bán nhạc cụ, sự kiện…) hoặc học phí trước khi dùng app. Chỉ quản trị viên (RLS). */
export interface Income extends SoftRow {
  income_date: string
  category: string
  /** Môn học (nếu là học phí nhập tay), để tính vào doanh thu theo môn */
  subject: string
  amount: number
  note: string
}

/** Lương/giờ nhân viên, chỉ quản trị viên đọc được. */
export interface StaffRate {
  staff_id: string
  hourly_rate: number
  /** % hoa hồng trên học phí đã thu của phiếu Đăng ký mới / Gia hạn do NV này tư vấn */
  commission_new_pct: number
  commission_renew_pct: number
}

/** Hoa hồng / thưởng nhập tay (chỉ quản trị viên) */
export interface Commission extends SoftRow {
  staff_id: string
  commission_date: string
  amount: number
  note: string
}

/** Tài khoản ngân hàng nhận lương (chỉ quản trị viên) */
export interface PayeeAccount {
  person_type: "teacher" | "staff"
  person_id: string
  bank_code: string
  account_no: string
  holder: string
}

export interface MarketingEvent extends SoftRow {
  event_date: string
  type: string
  name: string
  place: string
  cost: number
  attendees: number
  contacts: number
  note: string
}

/** Lịch làm việc nhân viên / lịch rảnh giáo viên. Dòng tuần: weekday; dòng theo ngày: on_date. */
export interface Schedule extends SoftRow {
  person_type: "staff" | "teacher"
  person_id: string
  weekday: number | null
  on_date: string | null
  start_time: string
  end_time: string
  /** work: ca làm NV · free: GV rảnh · off: nghỉ ngày on_date · cover: person_id làm thay cover_for ngày on_date */
  kind: "work" | "free" | "off" | "cover"
  cover_for: string
  note: string
}

/** Việc cần làm của nhân viên. staff_id rỗng = ai trong ca cũng làm được. */
export interface Task extends SoftRow {
  title: string
  staff_id: string
  due_date: string
  due_time: string
  tag: string
  repeat: "" | "day" | "week" | "month"
  done: Record<string, { by: string; at: string }>
  note: string
}

export type KpiKind = "revenue" | "new_students" | "leads" | "posts" | "renewals"
/** Chỉ tiêu tháng (quản trị viên đặt). staff_id rỗng = cả trung tâm. */
export interface Kpi extends SoftRow {
  month: string
  staff_id: string
  kind: KpiKind
  target: number
  note: string
}

export interface AuditEntry {
  id: number
  at: string
  actor: string | null
  actor_name: string
  table_name: string
  row_key: string
  action: "insert" | "update" | "delete" | "trash" | "restore"
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
}

/** Toàn bộ dữ liệu nghiệp vụ, nạp một lần (dữ liệu nhỏ) rồi tính toán ở client như app cũ. */
export interface Db {
  settings: Settings
  teachers: Teacher[]
  staff: Staff[]
  leads: Lead[]
  students: Student[]
  classes: ClassRow[]
  sessions: AttendanceSession[]
  marks: AttendanceMark[]
  invoices: Invoice[]
  extraShifts: ExtraShift[]
  staffShifts: StaffShift[]
  profiles: Profile[]
  posts: Post[]
  expenses: Expense[]
  incomes: Income[]
  staffRates: StaffRate[]
  commissions: Commission[]
  payeeAccounts: PayeeAccount[]
  marketingEvents: MarketingEvent[]
  schedules: Schedule[]
  tasks: Task[]
  kpis: Kpi[]
  /** Chi nhánh đang xem */
  branchId: string
}

export type SoftTable =
  | "teachers"
  | "staff"
  | "leads"
  | "students"
  | "classes"
  | "invoices"
  | "extra_shifts"
  | "staff_shifts"
  | "posts"
  | "expenses"
  | "incomes"
  | "commissions"
  | "marketing_events"
  | "schedules"
  | "tasks"
  | "kpis"
