/* Logic nghiệp vụ, chuyển nguyên từ SOUL_DEMO_3-3.html (giữ đúng cách tính của app cũ).
   Dữ liệu nhỏ nên tính hết ở client, như bản cũ. */
import { MAX_GROUP, SUBJECT_CODE } from "./constants.ts"
import { noAccent, timeToMin, weekRange } from "./format.ts"
import type {
  AttendanceSession,
  ClassRow,
  Db,
  Invoice,
  MarkStatus,
  Settings,
  Student,
  Teacher,
  TeacherStatus,
} from "./types.ts"

export const live = <T extends { deleted_at?: string | null }>(a: T[]) => a.filter((x) => !x.deleted_at)

/** '1' = lớp 1 kèm 1, 'g' = lớp nhóm */
export const classType = (c: { subject: string }) => (/1\/1/.test(c.subject) ? "1" : "g")
export const capacity = (c: ClassRow) => (classType(c) === "1" ? 1 : MAX_GROUP)
export const isFull = (c: ClassRow) => c.is_full || capacity(c) - c.student_ids.length <= 0
export const freeSlots = (c: ClassRow) => (isFull(c) ? 0 : Math.max(0, capacity(c) - c.student_ids.length))
export const classHours = (c: ClassRow) => {
  const f = timeToMin(c.start_time) ?? 0
  const t = timeToMin(c.end_time) ?? 0
  const h = (t - f) / 60
  return h > 0 ? h : 1
}
export const rate = (t: Teacher | undefined, type: string) => (t ? (type === "1" ? t.rate_1on1 : t.rate_group) : 0)
export const calcAmount = (base: number, disc: number, ded: number) =>
  Math.round(((Number(base) || 0) * (100 - (Number(disc) || 0))) / 100) - (Number(ded) || 0)

export const sessionKey = (date: string, classId: string) => `${date}|${classId}`

export interface Model {
  db: Db
  settings: Settings
  students: Student[]
  teachers: Teacher[]
  classes: ClassRow[]
  student: (id?: string | null) => Student | undefined
  teacher: (id?: string | null) => Teacher | undefined
  cls: (id?: string | null) => ClassRow | undefined
  /** Dòng buổi học (nếu có) theo "ngày|lớp" */
  session: (date: string, classId: string) => AttendanceSession | undefined
  /** Điểm danh HV theo "ngày|lớp" */
  marks: (date: string, classId: string) => Map<string, MarkStatus>
  /** Tất cả "ngày|lớp" có dữ liệu điểm danh */
  attendanceKeys: string[]
  /** Số buổi còn lại của từng học viên */
  remaining: Map<string, number>
  classesByStudent: Map<string, ClassRow[]>
}

export function buildModel(db: Db): Model {
  const students = live(db.students)
  const teachers = live(db.teachers)
  const classes = live(db.classes)
  const sMap = new Map(db.students.map((s) => [s.id, s]))
  const tMap = new Map(db.teachers.map((t) => [t.id, t]))
  const cMap = new Map(db.classes.map((c) => [c.id, c]))
  const sesMap = new Map(db.sessions.map((s) => [sessionKey(s.session_date, s.class_id), s]))
  const markMap = new Map<string, Map<string, MarkStatus>>()
  const used = new Map<string, number>()
  for (const m of db.marks) {
    const k = sessionKey(m.session_date, m.class_id)
    let mm = markMap.get(k)
    if (!mm) markMap.set(k, (mm = new Map()))
    mm.set(m.student_id, m.status)
    if (m.status !== "L") used.set(m.student_id, (used.get(m.student_id) ?? 0) + 1)
  }
  const remaining = new Map<string, number>()
  for (const s of db.students) remaining.set(s.id, (s.opening_balance || 0) - (used.get(s.id) ?? 0))
  for (const i of db.invoices) {
    if (i.deleted_at || !i.paid || !remaining.has(i.student_id)) continue
    remaining.set(i.student_id, (remaining.get(i.student_id) ?? 0) + (Number(i.sessions) || 0))
  }
  const classesByStudent = new Map<string, ClassRow[]>()
  for (const c of classes)
    for (const sid of c.student_ids) {
      const a = classesByStudent.get(sid) ?? []
      a.push(c)
      classesByStudent.set(sid, a)
    }
  const empty = new Map<string, MarkStatus>()
  const keys = new Set<string>([...sesMap.keys(), ...markMap.keys()])
  return {
    db,
    settings: db.settings,
    students,
    teachers,
    classes,
    student: (id) => (id ? sMap.get(id) : undefined),
    teacher: (id) => (id ? tMap.get(id) : undefined),
    cls: (id) => (id ? cMap.get(id) : undefined),
    session: (d, c) => sesMap.get(sessionKey(d, c)),
    marks: (d, c) => markMap.get(sessionKey(d, c)) ?? empty,
    attendanceKeys: [...keys].sort(),
    remaining,
    classesByStudent,
  }
}

export const studentNames = (m: Model, c: ClassRow) =>
  c.student_ids.map((i) => m.student(i)?.name).filter(Boolean).join(" - ")
export const className = (m: Model, c: ClassRow) => `${c.subject} · ${studentNames(m, c) || "(chưa có HV)"}`

/** GV đứng lớp ngày đó: GV dạy thay nếu có, không thì GV theo lịch. */
export const sessionTeacherId = (m: Model, date: string, c: ClassRow) => m.session(date, c.id)?.teacher_id || c.teacher_id
/** Trạng thái GV thực tế: đặt tay, hoặc tự tính "Có dạy" khi có HV C/K/B. */
export const effectiveTeacherStatus = (m: Model, date: string, classId: string): TeacherStatus => {
  const s = m.session(date, classId)
  if (s?.teacher_status) return s.teacher_status
  for (const v of m.marks(date, classId).values()) if (v === "P" || v === "A" || v === "B") return "P"
  return ""
}
/** Phút GV đến trễ (không quá độ dài buổi). */
export const lateMinutes = (s: AttendanceSession | undefined, c: ClassRow) => {
  const a = timeToMin(s?.arrival_time)
  const f = timeToMin(c.start_time)
  if (a == null || f == null) return 0
  return Math.min(Math.max(0, a - f), Math.round(classHours(c) * 60))
}
export const lateDeduction = (settings: Settings, minutes: number, t: Teacher | undefined, type: string) =>
  minutes > (Number(settings.late_grace_min) || 0)
    ? Math.round((minutes / 60) * rate(t, type) * (Number(settings.late_penalty_pct) || 0) / 100)
    : 0

/* ============ MÃ HỌC VIÊN ============ */
const ini = (n: string) =>
  noAccent(n)
    .replace(/[^A-Za-z0-9 +-]/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .join("") || "HV"
export function genCode(x: Pick<Student, "id" | "name" | "subject" | "reg_year">, all: Student[]) {
  const b = `${ini(x.name)}-${SUBJECT_CODE[x.subject] ?? "X"}${x.reg_year ? `-${x.reg_year}` : ""}`
  let c = b
  let k = 2
  while (all.some((y) => y.id !== x.id && !y.deleted_at && y.code === c)) c = `${b}-${k++}`
  return c
}

/* ============ HỌC PHÍ ============ */
export const invoiceKind = (i: Pick<Invoice, "kind">) => (i.kind === "new" ? "Đăng ký mới" : "Gia hạn")
export function qrContent(m: Model, invs: Invoice[]) {
  const f = (v: Invoice, full: boolean) => {
    const x = m.student(v.student_id)
    const code = SUBJECT_CODE[x?.subject ?? ""] ?? noAccent(x?.subject)
    return full
      ? `${noAccent(x?.name)} - ${code} - ${v.sessions} buoi - ${x?.code ?? ""}`
      : `${code} ${v.sessions}b ${x?.code ?? ""}`
  }
  let t = invs.map((v) => f(v, true)).join(" + ")
  if (t.length > 50) t = invs.map((v) => f(v, false)).join(" + ")
  return t.slice(0, 50)
}
export const qrUrl = (s: Settings, amount: number, content: string) =>
  `https://img.vietqr.io/image/${encodeURIComponent(s.bank_code)}-${encodeURIComponent(s.bank_account)}-compact2.png?amount=${Math.round(Number(amount)) || 0}&addInfo=${encodeURIComponent(content)}&accountName=${encodeURIComponent(s.bank_holder)}`

/* ============ DẠY THAY / NGHỈ ============ */
export interface SubEntry {
  date: string
  c: ClassRow
  s: AttendanceSession
  sub: boolean
  off: boolean
}
export function subList(m: Model, from?: string): SubEntry[] {
  const o: SubEntry[] = []
  for (const s of m.db.sessions) {
    const c = m.cls(s.class_id)
    if (!c || c.deleted_at || (from && s.session_date < from)) continue
    const sub = !!(s.teacher_id && c.teacher_id && s.teacher_id !== c.teacher_id)
    const off = s.teacher_status === "A"
    if (sub || off) o.push({ date: s.session_date, c, s, sub, off })
  }
  return o.sort((a, b) => b.date.localeCompare(a.date))
}

/* ============ BÁO CÁO THÁNG ============ */
export interface PayRow {
  t: Teacher
  sessions: number
  h1: number
  hg: number
  hx: number
  pay: number
  lateCount: number
  lateMin: number
  deduct: number
}
export interface LateRow {
  date: string
  teacher: string
  cls: string
  from: string
  arrival: string
  minutes: number
  deduct: number
}
export function monthReport(m: Model, ym: string) {
  const pay = new Map<string, PayRow>()
  const row = (t: Teacher) => {
    let r = pay.get(t.id)
    if (!r) pay.set(t.id, (r = { t, sessions: 0, h1: 0, hg: 0, hx: 0, pay: 0, lateCount: 0, lateMin: 0, deduct: 0 }))
    return r
  }
  const late: LateRow[] = []
  for (const k of m.attendanceKeys) {
    const [d, cid] = k.split("|")
    if (!d.startsWith(ym)) continue
    const c = m.cls(cid)
    const e = effectiveTeacherStatus(m, d, cid)
    if (!c || (e !== "P" && e !== "M")) continue
    const t = m.teacher(sessionTeacherId(m, d, c))
    if (!t) continue
    const h = classHours(c)
    const ty = classType(c)
    const r = row(t)
    r.sessions++
    if (ty === "1") r.h1 += h
    else r.hg += h
    r.pay += h * rate(t, ty)
    const s = m.session(d, cid)
    const lm = lateMinutes(s, c)
    if (lm > 0) {
      const dd = lateDeduction(m.settings, lm, t, ty)
      r.lateMin += lm
      r.lateCount++
      r.deduct += dd
      late.push({ date: d, teacher: t.name, cls: className(m, c), from: c.start_time, arrival: s?.arrival_time ?? "", minutes: lm, deduct: dd })
    }
  }
  for (const x of live(m.db.extraShifts)) {
    const t = m.teacher(x.teacher_id)
    if (!t || !x.shift_date.startsWith(ym)) continue
    const r = row(t)
    r.hx += Number(x.hours) || 0
    r.pay += (Number(x.hours) || 0) * rate(t, x.kind)
  }
  const payRows = m.teachers.map((t) => pay.get(t.id) ?? { t, sessions: 0, h1: 0, hg: 0, hx: 0, pay: 0, lateCount: 0, lateMin: 0, deduct: 0 })
  return { payRows, late: late.sort((a, b) => a.date.localeCompare(b.date)) }
}

/** Bảng điểm danh tháng: student → ngày (1..31) → mã */
export function monthMatrix(m: Model, ym: string) {
  const marks = new Map<string, Map<number, MarkStatus>>()
  for (const x of m.db.marks) {
    if (!x.session_date.startsWith(ym)) continue
    const mm = marks.get(x.student_id) ?? new Map()
    mm.set(Number(x.session_date.slice(8)), x.status)
    marks.set(x.student_id, mm)
  }
  const paidDays = new Map<string, Set<number>>()
  for (const i of live(m.db.invoices)) {
    if (!i.paid || !i.paid_date?.startsWith(ym)) continue
    const s = paidDays.get(i.student_id) ?? new Set()
    s.add(Number(i.paid_date.slice(8)))
    paidDays.set(i.student_id, s)
  }
  return { marks, paidDays }
}

/** Ô số liệu của Báo cáo: lớp trong tuần + các chỉ số tháng. */
export function overviewStats(m: Model, ym: string, weekOf: string) {
  const [w1, w2] = weekRange(weekOf)
  let held = 0
  let teacherAbsent = 0
  const c = { P: 0, L: 0, A: 0, B: 0 }
  const present = new Set<string>()
  const absent = new Set<string>()
  for (const k of m.attendanceKeys) {
    const [d, cid] = k.split("|")
    if (d >= w1 && d <= w2 && m.cls(cid)) {
      const e = effectiveTeacherStatus(m, d, cid)
      if (e === "P" || e === "M") held++
      else if (e === "A") teacherAbsent++
    }
  }
  for (const x of m.db.marks) {
    if (!x.session_date.startsWith(ym) || !m.student(x.student_id)) continue
    c[x.status]++
    if (x.status === "P" || x.status === "B") present.add(x.student_id)
    else absent.add(x.student_id)
  }
  const invs = live(m.db.invoices)
  const paid = invs.filter((i) => i.paid && i.paid_date?.startsWith(ym))
  const owe = invs.filter((i) => !i.paid)
  const sum = (a: Invoice[]) => a.reduce((x, i) => x + (Number(i.amount) || 0), 0)
  const low = m.students.filter((s) => (m.remaining.get(s.id) ?? 0) <= 1)
  return {
    week: [w1, w2] as const,
    held,
    teacherAbsent,
    scheduled: m.classes.length,
    marks: c,
    presentStudents: present.size,
    absentStudents: absent.size,
    paid,
    paidNew: paid.filter((i) => i.kind === "new"),
    paidRenew: paid.filter((i) => i.kind === "renew"),
    owe,
    low,
    sum,
    distinct: (a: Invoice[]) => new Set(a.map((i) => i.student_id)).size,
  }
}

/** Xếp hạng chốt học viên: Tiềm năng "Thành công" + phiếu "Đăng ký mới" có người tư vấn. */
export function closerRanking(m: Model, ym: string) {
  const people = new Map<string, { month: number; total: number }>()
  const add = (n: string, inMonth: boolean) => {
    if (!n) return
    const o = people.get(n) ?? { month: 0, total: 0 }
    o.total++
    if (inMonth) o.month++
    people.set(n, o)
  }
  const won = live(m.db.leads).filter((l) => l.status === "Thành công")
  const wonIds = new Set(won.map((l) => l.id))
  for (const l of won) add(l.advisor, (l.converted_date ?? l.contact_date ?? "").startsWith(ym))
  for (const i of live(m.db.invoices)) {
    if (i.kind !== "new" || !i.advisor) continue
    const s = m.student(i.student_id)
    if (s?.lead_id && wonIds.has(s.lead_id)) continue
    add(i.advisor, i.issue_date.startsWith(ym))
  }
  const staffNames = new Set(live(m.db.staff).map((s) => s.name))
  const teacherNames = new Set(m.teachers.map((t) => t.name))
  return [...people.entries()]
    .map(([name, o]) => ({
      name,
      role: staffNames.has(name) ? "Nhân viên" : teacherNames.has(name) ? "Giáo viên" : "",
      ...o,
    }))
    .sort((a, b) => b.month - a.month || b.total - a.total)
}

/** Người lập phiếu / tư vấn: nhân viên (+ giáo viên) */
export function peopleOptions(m: Model, withTeachers = false, current?: string) {
  const a = live(m.db.staff).map((s) => ({ value: s.name, label: `${s.name} (${s.role})` }))
  if (withTeachers) for (const t of m.teachers) a.push({ value: t.name, label: `${t.name} (Giáo viên)` })
  if (current && !a.some((x) => x.value === current)) a.push({ value: current, label: current })
  return a
}
