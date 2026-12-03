/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Logic nghiệp vụ, chuyển nguyên từ SOUL_DEMO_3-3.html (giữ đúng cách tính của app cũ).
   Dữ liệu nhỏ nên tính hết ở client, như bản cũ. */
import { MAX_GROUP, SALARY_STAFF, SALARY_TEACHER, SUBJECT_CODE } from "./constants.ts"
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
/** Học trải nghiệm ghép vào lớp nhóm (Piano nhóm, Guitar nhóm…), nên lớp nhóm nào cũng nhận học viên Trải nghiệm. */
export const TRIAL_SUBJECT = "Trải nghiệm"
export const classFitsSubject = (c: { subject: string }, subject: string) =>
  c.subject === subject || (subject === TRIAL_SUBJECT && (c.subject === TRIAL_SUBJECT || (classType(c) === "g" && /nhóm/i.test(c.subject))))
export const isFull = (c: ClassRow) => c.is_full || capacity(c) - c.student_ids.length <= 0
export const freeSlots = (c: ClassRow) => (c.is_makeup || isFull(c) ? 0 : Math.max(0, capacity(c) - c.student_ids.length))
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
  const doneMakeups = finishedMakeups(db)
  // Lịch học bù đã học xong rời khỏi lịch (như mkDone của v8-1) nhưng vẫn tra được qua m.cls() để tính lương.
  const classes = live(db.classes).filter((c) => !doneMakeups.has(c.id))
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

/** Lịch học bù đã xong: mọi học viên có mặt / học bù vào một ngày trước hôm nay. */
function finishedMakeups(db: Db) {
  const t = new Date()
  const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`
  const done = new Set<string>()
  const makeups = db.classes.filter((c) => c.is_makeup && !c.deleted_at && c.student_ids.length)
  if (!makeups.length) return done
  const byKey = new Map<string, Map<string, string>>()
  for (const x of db.marks) {
    if (x.session_date >= today) continue
    const k = `${x.session_date}|${x.class_id}`
    const mm = byKey.get(k) ?? new Map()
    mm.set(x.student_id, x.status)
    byKey.set(k, mm)
  }
  const liveStudents = new Set(db.students.filter((s) => !s.deleted_at).map((s) => s.id))
  for (const c of makeups) {
    const ss = c.student_ids.filter((s) => liveStudents.has(s))
    if (!ss.length) continue
    for (const [k, mm] of byKey) {
      if (!k.endsWith(`|${c.id}`)) continue
      if (ss.every((s) => mm.get(s) === "P" || mm.get(s) === "B")) {
        done.add(c.id)
        break
      }
    }
  }
  return done
}

/** Buổi học có diễn ra ngày `date` không: lịch bù chỉ đúng ngày bù, lịch chính theo thứ. */
export const onDay = (c: ClassRow, date: string) =>
  c.is_makeup && c.makeup_date ? c.makeup_date === date : c.weekday === new Date(`${date}T00:00:00`).getDay()
/** Lớp mà một lịch học bù "học chung" (meta.joins), nếu có. */
export const joinsOf = (c: ClassRow) => (c.meta as { joins?: string } | null)?.joins
/** Lịch học bù học chung một lớp nhóm có buổi đúng ngày đó: hiện bên trong lớp đó, không thành dòng riêng. */
export const isGuestRow = (m: Model, c: ClassRow) => {
  if (!c.is_makeup || !c.makeup_date) return false
  const host = m.cls(joinsOf(c))
  return !!host && !host.is_makeup && onDay(host, c.makeup_date)
}
/** Các lịch học bù học chung lớp `hostId` ngày `date` (kể cả lịch đã học xong, đã rời m.classes). */
export const guestRows = (m: Model, date: string, hostId: string) =>
  live(m.db.classes).filter((x) => x.is_makeup && x.makeup_date === date && joinsOf(x) === hostId)
/** Các buổi của một ngày, theo giờ (học bù học chung nằm trong lớp chủ, không tính riêng). */
/** Giờ học đổi riêng một ngày (attendance_sessions.meta.time), VD lịch 14:00 mà hôm đó 16:30 mới học. */
export const sessionTime = (s?: AttendanceSession) => {
  const t = (s?.meta as { time?: { start?: string; end?: string } } | undefined)?.time
  return t?.start && t?.end ? { start: t.start, end: t.end } : null
}
/** Lớp với giờ đúng của ngày đó (đã tính đổi giờ riêng ngày). Bản sao cùng id; sửa lịch cố định thì dùng m.cls(id). */
export function onDate(m: Model, date: string, c: ClassRow): ClassRow {
  const t = sessionTime(m.session(date, c.id))
  return t ? { ...c, start_time: t.start, end_time: t.end } : c
}
/** Giờ cố định của lớp khi ngày đó đã đổi giờ (để hiện "lịch 14:00"), không đổi thì null. */
export const movedFrom = (m: Model, c: ClassRow) => {
  const o = m.cls(c.id)
  return o && (o.start_time !== c.start_time || o.end_time !== c.end_time) ? o : null
}

export const classesOn = (m: Model, date: string) =>
  m.classes
    .filter((c) => onDay(c, date) && !isGuestRow(m, c))
    .map((c) => onDate(m, date, c))
    .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject))

/** "Nâng cao 1" → "NC1"; Basics giữ nguyên. */
export const levelShort = (lv: string) => lv.replace(/^\s*Nâng cao\s*/i, "NC").trim()
/** Trình độ của lớp lấy từ hồ sơ học viên (không nhập tay): các trình độ khác nhau, theo thứ tự học viên. */
export const classLevel = (m: Model, c: ClassRow) =>
  [...new Set(c.student_ids.map((id) => m.student(id)).filter((s) => s && !s.deleted_at && s.level).map((s) => levelShort(s!.level)))].join(" - ")

/** Lịch cố định (không tính lịch học bù). */
export const regularClasses = (m: Model) => m.classes.filter((c) => !c.is_makeup)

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
/** Lương GV theo tháng — dùng chung payReport (có quy tắc 50% của bản v5). */
export function monthReport(m: Model, ym: string) {
  return payReport(m, `${ym}-01`, `${ym}-31`)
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

/* ======================================================================
   v5 — báo cáo theo kỳ, lương 50%, đánh giá GV, tài chính, bảo lưu, marketing
   ====================================================================== */

export type Period = "d" | "w" | "m" | "y"
const pad2 = (n: number) => String(n).padStart(2, "0")
const ymd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
/** Cộng n tháng, giữ ngày (không vượt cuối tháng). */
export function addMonths(d: string, n: number) {
  const [y, m, dd] = d.split("-").map(Number)
  const x = new Date(y, m - 1 + n, 1)
  const last = new Date(y, m + n, 0).getDate()
  x.setDate(Math.min(dd, last))
  return ymd(x)
}
/** [từ, đến, nhãn] của kỳ chứa ngày d. */
export function periodRange(p: Period, d: string): [string, string, string] {
  const y = d.slice(0, 4)
  const mo = d.slice(5, 7)
  const vdd = (s: string) => s.split("-").reverse().join("/")
  if (p === "d") return [d, d, `Ngày ${vdd(d)}`]
  if (p === "w") {
    const [a, b] = weekRange(d)
    return [a, b, `Tuần ${vdd(a)} – ${vdd(b)}`]
  }
  if (p === "m") return [`${y}-${mo}-01`, `${y}-${mo}-31`, `Tháng ${Number(mo)}/${y}`]
  return [`${y}-01-01`, `${y}-12-31`, `Năm ${y}`]
}
export function shiftPeriod(p: Period, d: string, n: number) {
  if (p === "d" || p === "w") {
    const x = new Date(`${d}T00:00:00`)
    x.setDate(x.getDate() + (p === "w" ? 7 * n : n))
    return ymd(x)
  }
  return addMonths(d, p === "m" ? n : 12 * n)
}
const inRange = (d: string | null | undefined, a: string, b: string) => !!d && d >= a && d <= b

/** Điểm danh cả buổi: học viên của lớp + học viên học bù học chung lớp đó ngày đó (điểm ở dòng học bù). */
function sessionMarks(m: Model, date: string, classId: string) {
  const v = [...m.marks(date, classId).values()]
  for (const g of guestRows(m, date, classId)) v.push(...m.marks(date, g.id).values())
  return v
}
/** Số người thật sự học buổi đó: có mặt / học bù (kể cả học bù học chung) + khách học thử đã đến. */
export function attendeeCount(m: Model, date: string, classId: string) {
  let n = sessionMarks(m, date, classId).filter((v) => v === "P" || v === "B").length
  for (const l of m.db.leads) {
    if (l.deleted_at) continue
    const tr = (l.meta as { trials?: { date: string; class_id: string; came: boolean | null }[] } | undefined)?.trials
    if (Array.isArray(tr)) n += tr.filter((t) => t.date === date && t.class_id === classId && t.came === true).length
  }
  return n
}

/** Buổi chỉ có HV nghỉ không phép (không ai có mặt / học bù) mà GV vẫn đến: GV nhận 50%. */
export function isHalfPay(m: Model, date: string, classId: string) {
  const v = sessionMarks(m, date, classId)
  return v.length > 0 && v.includes("A") && !v.includes("P") && !v.includes("B") && attendeeCount(m, date, classId) === 0
}

/** Số phút tính lương đặt tay cho buổi (meta.pay_min), VD GV đến mà HV xin nghỉ, GV ngồi chờ 30 phút. */
export const payMinutes = (s: AttendanceSession | undefined): number | null => {
  const v = (s?.meta as { pay_min?: unknown } | undefined)?.pay_min
  return typeof v === "number" && v >= 0 ? v : null
}

/** Lương GV của một buổi: giờ × đơn giá, 50% khi chỉ có HV nghỉ không phép, trừ đi trễ.
    Buổi có số phút tính lương đặt tay: trả đúng số phút đó, không 50%, không trừ trễ. null = buổi không có lương. */
export function sessionPay(m: Model, d: string, cid: string) {
  const c0 = m.cls(cid)
  const c = c0 && onDate(m, d, c0)
  const e = effectiveTeacherStatus(m, d, cid)
  if (!c || (e !== "P" && e !== "M")) return null
  const t = m.teacher(sessionTeacherId(m, d, c))
  if (!t) return null
  const s = m.session(d, cid)
  const pm = payMinutes(s)
  // Lớp nhóm mà buổi đó chỉ 1 người học: tính lương 1/1; từ 2 người trở lên: lương nhóm (Hoan 02/12/2026).
  const solo = classType(c) === "g" && attendeeCount(m, d, cid) === 1
  const ty = solo ? "1" : classType(c)
  const h = pm != null ? pm / 60 : classHours(c)
  const half = pm == null && isHalfPay(m, d, cid)
  const rt = rate(t, ty) * (half ? 0.5 : 1)
  const lm = pm != null ? 0 : lateMinutes(s, c)
  const ded = lateDeduction(m.settings, lm, t, ty)
  return { c, t, e, ty, solo, h, half, payMin: pm, rt, lm, ded, gross: h * rt, s }
}

export interface PayRowV5 extends PayRow {
  /** Số buổi chỉ trả 50% */
  halfCount: number
}
/** Lương GV trong khoảng [a, b]: giờ × đơn giá, 50% khi HV nghỉ không phép, trừ đi trễ. */
export function payReport(m: Model, a: string, b: string) {
  const pay = new Map<string, PayRowV5>()
  const row = (t: Teacher) => {
    let r = pay.get(t.id)
    if (!r) pay.set(t.id, (r = { t, sessions: 0, h1: 0, hg: 0, hx: 0, pay: 0, lateCount: 0, lateMin: 0, deduct: 0, halfCount: 0 }))
    return r
  }
  const late: LateRow[] = []
  for (const k of m.attendanceKeys) {
    const [d, cid] = k.split("|")
    if (d < a || d > b) continue
    const p = sessionPay(m, d, cid)
    if (!p) continue
    const r = row(p.t)
    r.sessions++
    if (p.ty === "1") r.h1 += p.h
    else r.hg += p.h
    r.pay += p.gross
    if (p.half) r.halfCount++
    if (p.lm > 0) {
      r.lateMin += p.lm
      r.lateCount++
      r.deduct += p.ded
      late.push({ date: d, teacher: p.t.name, cls: className(m, p.c), from: p.c.start_time, arrival: p.s?.arrival_time ?? "", minutes: p.lm, deduct: p.ded })
    }
  }
  for (const x of live(m.db.extraShifts)) {
    const t = m.teacher(x.teacher_id)
    if (!t || !inRange(x.shift_date, a, b)) continue
    const r = row(t)
    r.hx += Number(x.hours) || 0
    r.pay += (Number(x.hours) || 0) * rate(t, x.kind)
  }
  const payRows = m.teachers.map((t) => pay.get(t.id) ?? { t, sessions: 0, h1: 0, hg: 0, hx: 0, pay: 0, lateCount: 0, lateMin: 0, deduct: 0, halfCount: 0 })
  return { payRows, late: late.sort((x, y) => x.date.localeCompare(y.date)) }
}

/** Ô số liệu Báo cáo theo kỳ. */
export function rangeStats(m: Model, a: string, b: string) {
  let held = 0
  let teacherAbsent = 0
  const c = { P: 0, L: 0, A: 0, B: 0 }
  const present = new Set<string>()
  const absent = new Set<string>()
  for (const k of m.attendanceKeys) {
    const [d, cid] = k.split("|")
    if (d < a || d > b || !m.cls(cid)) continue
    const e = effectiveTeacherStatus(m, d, cid)
    if (e === "P" || e === "M") held++
    else if (e === "A") teacherAbsent++
  }
  for (const x of m.db.marks) {
    if (!inRange(x.session_date, a, b) || !m.student(x.student_id)) continue
    c[x.status]++
    if (x.status === "P" || x.status === "B") present.add(x.student_id)
    else absent.add(x.student_id)
  }
  const invs = live(m.db.invoices)
  const paid = invs.filter((i) => i.paid && inRange(i.paid_date, a, b))
  const owe = invs.filter((i) => !i.paid)
  const sum = (l: Invoice[]) => l.reduce((x, i) => x + (Number(i.amount) || 0), 0)
  const low = m.students.filter((s) => !s.status && (m.remaining.get(s.id) ?? 0) <= 1)
  return {
    held,
    teacherAbsent,
    scheduled: m.classes.filter((x) => !x.is_makeup).length,
    marks: c,
    presentStudents: present.size,
    absentStudents: absent.size,
    paid,
    paidNew: paid.filter((i) => i.kind === "new"),
    paidRenew: paid.filter((i) => i.kind === "renew"),
    owe,
    low,
    hold: m.students.filter((s) => s.status === "hold").length,
    left: m.students.filter((s) => s.status === "left").length,
    sum,
    distinct: (l: Invoice[]) => new Set(l.map((i) => i.student_id)).size,
  }
}

/** Xếp hạng chốt học viên trong khoảng [a, b] (bản theo kỳ của closerRanking). */
export function closerRankingRange(m: Model, a: string, b: string) {
  const people = new Map<string, { month: number; total: number }>()
  const add = (n: string, inP: boolean) => {
    if (!n) return
    const o = people.get(n) ?? { month: 0, total: 0 }
    o.total++
    if (inP) o.month++
    people.set(n, o)
  }
  const won = live(m.db.leads).filter((l) => l.status === "Thành công")
  const wonIds = new Set(won.map((l) => l.id))
  for (const l of won) add(l.advisor, inRange(l.converted_date ?? l.contact_date, a, b))
  for (const i of live(m.db.invoices)) {
    if (i.kind !== "new" || !i.advisor) continue
    const s = m.student(i.student_id)
    if (s?.lead_id && wonIds.has(s.lead_id)) continue
    add(i.advisor, inRange(i.issue_date, a, b))
  }
  const staffNames = new Set(live(m.db.staff).map((s) => s.name))
  const teacherNames = new Set(m.teachers.map((t) => t.name))
  return [...people.entries()]
    .map(([name, o]) => ({ name, role: staffNames.has(name) ? "Nhân viên" : teacherNames.has(name) ? "Giáo viên" : "", inPeriod: o.month, total: o.total }))
    .sort((x, y) => y.inPeriod - x.inPeriod || y.total - x.total)
}

/** Đánh giá giáo viên: giữ chân = (đang học + bảo lưu) ÷ tổng HV từng học với GV; còn lại tính trong kỳ. */
export function teacherEval(m: Model, a: string, b: string, payRows: PayRowV5[]) {
  type Acc = { active: Set<string>; hold: Set<string>; left: Set<string>; P: number; L: number; A: number; B: number; renew: number; sub: number; taught: number }
  const st = new Map<string, Acc>()
  const g = (t: string) => {
    let o = st.get(t)
    if (!o) st.set(t, (o = { active: new Set(), hold: new Set(), left: new Set(), P: 0, L: 0, A: 0, B: 0, renew: 0, sub: 0, taught: 0 }))
    return o
  }
  for (const c of m.classes) if (c.teacher_id) for (const s of c.student_ids) g(c.teacher_id).active.add(s)
  for (const s of m.students) if (s.status) for (const t of s.left_teacher_ids) g(t)[s.status === "hold" ? "hold" : "left"].add(s.id)
  for (const k of m.attendanceKeys) {
    const [d, cid] = k.split("|")
    const c = m.cls(cid)
    if (!c || d < a || d > b) continue
    const t = sessionTeacherId(m, d, c)
    if (!t) continue
    const o = g(t)
    const e = effectiveTeacherStatus(m, d, cid)
    if (e === "P" || e === "M") o.taught++
    const s = m.session(d, cid)
    if (c.teacher_id && s?.teacher_id && s.teacher_id !== c.teacher_id) o.sub++
    for (const v of m.marks(d, cid).values()) o[v]++
  }
  for (const i of live(m.db.invoices)) {
    if (!i.paid || i.kind !== "renew" || !inRange(i.paid_date, a, b)) continue
    for (const c of m.classes) if (c.teacher_id && c.student_ids.includes(i.student_id)) g(c.teacher_id).renew++
  }
  const lateBy = new Map(payRows.map((r) => [r.t.id, r.lateCount]))
  return m.teachers.map((t) => {
    const o = g(t.id)
    const total = o.active.size + o.hold.size + o.left.size
    const att = o.P + o.B + o.L + o.A
    return {
      t,
      active: o.active.size,
      hold: o.hold.size,
      left: o.left.size,
      retention: total ? Math.round(((o.active.size + o.hold.size) * 100) / total) : null,
      taught: o.taught,
      attendanceRate: att ? Math.round(((o.P + o.B) * 100) / att) : null,
      unexcused: o.A,
      renew: o.renew,
      late: lateBy.get(t.id) ?? 0,
      sub: o.sub,
    }
  })
}

/** Giờ của một ca nhân viên (qua nửa đêm thì cộng 24h). */
export const staffShiftHours = (from: string, to: string) => {
  const f = timeToMin(from) ?? 0
  const t = timeToMin(to) ?? 0
  const h = (t - f) / 60
  return h < 0 ? h + 24 : h
}

/** Lương nhân viên trong kỳ = giờ làm × lương/giờ (lương/giờ chỉ quản trị viên đọc được). */
export interface CommissionDetail {
  date: string
  staff: string
  student: string
  kind: string
  amount: number
  pct: number
  value: number
}
/**
 * Lương nhân viên trong kỳ (v8-1) = giờ làm × lương/giờ
 *   + hoa hồng tự động (% học phí các phiếu ĐÃ THU do NV đó tư vấn/chốt, % riêng cho Đăng ký mới / Gia hạn)
 *   + hoa hồng / thưởng nhập tay. Lương/giờ, % chỉ quản trị viên đọc được.
 */
export function staffPay(m: Model, a: string, b: string) {
  const hours = new Map<string, number>()
  for (const x of live(m.db.staffShifts)) if (inRange(x.shift_date, a, b)) hours.set(x.staff_id, (hours.get(x.staff_id) ?? 0) + staffShiftHours(x.start_time, x.end_time))
  const rateOf = new Map(m.db.staffRates.map((r) => [r.staff_id, r]))
  const staff = live(m.db.staff)
  const auto = new Map<string, { value: number; count: number }>()
  const details: CommissionDetail[] = []
  for (const i of live(m.db.invoices)) {
    if (!i.paid || !inRange(i.paid_date, a, b) || !i.advisor) continue
    const s = staff.find((x) => x.name === i.advisor)
    if (!s) continue
    const r = rateOf.get(s.id)
    const pct = Number(i.kind === "new" ? r?.commission_new_pct : r?.commission_renew_pct) || 0
    if (!pct) continue
    const value = Math.round(((Number(i.amount) || 0) * pct) / 100)
    const o = auto.get(s.id) ?? { value: 0, count: 0 }
    o.value += value
    o.count++
    auto.set(s.id, o)
    details.push({ date: i.paid_date as string, staff: s.name, student: m.student(i.student_id)?.name ?? "", kind: invoiceKind(i), amount: Number(i.amount) || 0, pct, value })
  }
  const manual = new Map<string, number>()
  for (const x of live(m.db.commissions)) if (inRange(x.commission_date, a, b)) manual.set(x.staff_id, (manual.get(x.staff_id) ?? 0) + (Number(x.amount) || 0))
  const rows = staff.map((s) => {
    const h = hours.get(s.id) ?? 0
    const r = Number(rateOf.get(s.id)?.hourly_rate) || 0
    const wage = h * r
    const autoC = auto.get(s.id)?.value ?? 0
    const manualC = manual.get(s.id) ?? 0
    return {
      s,
      hours: h,
      rate: r,
      /** lương theo giờ (giữ tên `pay` cho chỗ cũ đang dùng) */
      pay: wage,
      wage,
      autoCommission: autoC,
      autoCount: auto.get(s.id)?.count ?? 0,
      manualCommission: manualC,
      commission: autoC + manualC,
      total: wage + autoC + manualC,
    }
  })
  return Object.assign(rows, { details: details.sort((x, y) => y.date.localeCompare(x.date)) })
}

/** Chi phí marketing trong kỳ = chi phí bài đăng + chi phí sự kiện / hoạt động. */
export function marketingCost(m: Model, a: string, b: string) {
  const posts = live(m.db.posts).filter((x) => inRange(x.post_date, a, b)).reduce((x, p) => x + (Number(p.cost) || 0), 0)
  const events = live(m.db.marketingEvents).filter((x) => inRange(x.event_date, a, b)).reduce((x, e) => x + (Number(e.cost) || 0), 0)
  return { posts, events, total: posts + events }
}

/** Tài chính trong kỳ: doanh thu (phiếu đã thu), chi phí (GV, NV, chi phí khác, chi phí bài đăng), lợi nhuận. */
export function financeReport(m: Model, a: string, b: string) {
  const paidInvoices = live(m.db.invoices).filter((i) => i.paid && inRange(i.paid_date, a, b))
  const revenueInvoices = paidInvoices.reduce((x, i) => x + (Number(i.amount) || 0), 0)
  const revenueNew = paidInvoices.filter((i) => i.kind === "new").reduce((x, i) => x + (Number(i.amount) || 0), 0)
  /* Khoản thu nhập tay: ngoài phiếu (bán nhạc cụ, sự kiện…) hoặc học phí trước khi dùng app */
  const incomes = live(m.db.incomes ?? []).filter((x) => inRange(x.income_date, a, b)).sort((x, y) => y.income_date.localeCompare(x.income_date))
  const incomeTotal = incomes.reduce((x, e) => x + (Number(e.amount) || 0), 0)
  const revenue = revenueInvoices + incomeTotal
  const { payRows, late } = payReport(m, a, b)
  const teacherGross = payRows.reduce((x, r) => x + r.pay, 0)
  const teacherDeduct = payRows.reduce((x, r) => x + r.deduct, 0)
  const expenses = live(m.db.expenses).filter((x) => inRange(x.expense_date, a, b)).sort((x, y) => y.expense_date.localeCompare(x.expense_date))
  const sumCat = (cat: string) => expenses.filter((x) => x.category === cat).reduce((x, e) => x + (Number(e.amount) || 0), 0)
  /* Lương nhập tay ở Chi phí (tháng chưa điểm danh / chấm ca trên app) cộng vào dòng lương, không vào "chi phí khác" */
  const teacherPayManual = sumCat(SALARY_TEACHER)
  const staffPayManual = sumCat(SALARY_STAFF)
  const teacherPayCalc = teacherGross - teacherDeduct
  const teacherPay = teacherPayCalc + teacherPayManual
  const staffRows = staffPay(m, a, b)
  const staffWageCalc = staffRows.reduce((x, r) => x + r.wage, 0)
  const staffTotal = staffWageCalc + staffPayManual
  const commissionTotal = staffRows.reduce((x, r) => x + r.commission, 0)
  const otherExpenses = expenses.filter((x) => x.category !== SALARY_TEACHER && x.category !== SALARY_STAFF)
  const byCat = new Map<string, number>()
  for (const x of otherExpenses) byCat.set(x.category, (byCat.get(x.category) ?? 0) + (Number(x.amount) || 0))
  const mk = marketingCost(m, a, b)
  const postCost = mk.total
  const other = otherExpenses.reduce((x, e) => x + (Number(e.amount) || 0), 0) + postCost
  const cost = teacherPay + staffTotal + commissionTotal + other
  const lines: [string, number][] = [
    ["Lương giáo viên", teacherPay],
    ["Lương nhân viên", staffTotal],
    ["Hoa hồng nhân viên", commissionTotal],
    ...[...byCat.entries()].filter(([, v]) => v),
    ...(postCost ? ([["Marketing (bài đăng / quảng cáo / sự kiện)", postCost]] as [string, number][]) : []),
  ]
  return {
    revenue, revenueInvoices, revenueNew, revenueRenew: revenueInvoices - revenueNew, incomes, incomeTotal, paidInvoices, byCat,
    payRows, late, teacherGross, teacherDeduct, teacherPay, teacherPayCalc, teacherPayManual,
    staffRows, staffTotal, staffWageCalc, staffPayManual, commissionTotal, commissionDetails: staffRows.details,
    expenses, postCost, marketing: mk, other, cost, profit: revenue - cost, lines,
  }
}

/* ---------- Bảo lưu / nghỉ học ---------- */
export const isActiveStudent = (s: Student) => !s.status
/**
 * Đổi trạng thái học viên như app v5: bảo lưu / nghỉ thì rút khỏi lớp (nhớ lớp và GV),
 * quay lại học thì xếp lại vào lớp cũ còn chỗ. Trả về các thay đổi để ghi DB.
 */
export function planStatusChange(m: Model, s: Student, st: Student["status"], date: string, note: string) {
  const classPatches: { id: string; student_ids: string[] }[] = []
  const lost: string[] = []
  let patch: Partial<Student>
  if (!st) {
    for (const cid of s.held_class_ids) {
      const c = m.cls(cid)
      if (!c || c.deleted_at || c.student_ids.includes(s.id)) continue
      if (capacity(c) - c.student_ids.length > 0) classPatches.push({ id: c.id, student_ids: [...c.student_ids, s.id] })
      else lost.push(`${className(m, c)} (${["CN", "T2", "T3", "T4", "T5", "T6", "T7"][c.weekday]} ${c.start_time})`)
    }
    patch = { status: "", status_date: null, hold_until: null, held_class_ids: [], status_note: note }
  } else {
    patch = { status: st, status_date: date, hold_until: st === "hold" ? addMonths(date, 1) : null, status_note: note }
    if (!s.status) {
      const cs = m.classes.filter((c) => c.student_ids.includes(s.id))
      patch.held_class_ids = cs.map((c) => c.id)
      patch.left_teacher_ids = [...new Set(cs.map((c) => c.teacher_id).filter(Boolean) as string[])]
      for (const c of cs) classPatches.push({ id: c.id, student_ids: c.student_ids.filter((x) => x !== s.id) })
    }
  }
  return { patch, classPatches, lost }
}
/** Bảo lưu sắp hết hạn (≤ 7 ngày tới) hoặc đã hết hạn. */
export function holdsDue(m: Model, today: string) {
  const limit = shiftPeriod("d", today, 7)
  return m.students.filter((s) => s.status === "hold" && s.hold_until && s.hold_until <= limit).sort((x, y) => (x.hold_until ?? "").localeCompare(y.hold_until ?? ""))
}

/** Thống kê buổi học trong khoá (từ lần thu tiền gần nhất) hoặc toàn bộ lịch sử — để gửi phụ huynh. */
export function courseReport(m: Model, studentId: string, all: boolean) {
  const lastPaid = live(m.db.invoices)
    .filter((i) => i.student_id === studentId && i.paid && i.paid_date)
    .sort((x, y) => (y.paid_date ?? "").localeCompare(x.paid_date ?? ""))[0]
  const from = !all && lastPaid ? (lastPaid.paid_date as string) : ""
  const rows = m.db.marks
    .filter((x) => x.student_id === studentId && (!from || x.session_date >= from))
    .sort((x, y) => x.session_date.localeCompare(y.session_date))
    .map((x) => {
      const c = m.cls(x.class_id)
      return { date: x.session_date, status: x.status, cls: c, teacher: c ? m.teacher(sessionTeacherId(m, x.session_date, c)) : undefined }
    })
  const n = { P: 0, L: 0, A: 0, B: 0 }
  for (const r of rows) n[r.status]++
  return { lastPaid, from, rows, counts: n, charged: n.P + n.A + n.B, remaining: m.remaining.get(studentId) ?? 0 }
}

/* ---------- Marketing ---------- */
export const sourceOf = (m: Model, s: Student) => s.source || (s.lead_id ? (m.db.leads.find((l) => l.id === s.lead_id)?.source ?? "") : "")
export function marketingReport(m: Model, a: string, b: string) {
  const posts = live(m.db.posts).filter((x) => inRange(x.post_date, a, b)).sort((x, y) => y.post_date.localeCompare(x.post_date))
  const leads = live(m.db.leads)
  const newLeads = leads.filter((l) => inRange(l.contact_date, a, b))
  const won = leads.filter((l) => l.status === "Thành công" && inRange(l.converted_date ?? l.contact_date, a, b))
  const paid = live(m.db.invoices).filter((i) => i.paid && inRange(i.paid_date, a, b))
  type G = { posts: number; views: number; inter: number; cost: number; leads: number; won: number; revenue: number }
  const G = new Map<string, G>()
  const g = (k: string) => {
    const key = k || "Chưa rõ"
    let o = G.get(key)
    if (!o) G.set(key, (o = { posts: 0, views: 0, inter: 0, cost: 0, leads: 0, won: 0, revenue: 0 }))
    return o
  }
  for (const p of posts) {
    const o = g(p.platform)
    o.posts++
    o.views += Number(p.views) || 0
    o.inter += Number(p.interactions) || 0
    o.cost += Number(p.cost) || 0
  }
  for (const e of live(m.db.marketingEvents).filter((x) => inRange(x.event_date, a, b))) {
    const o = g("Sự kiện")
    o.posts++
    o.cost += Number(e.cost) || 0
  }
  for (const l of newLeads) g(l.source).leads++
  for (const l of won) g(l.source).won++
  for (const i of paid) {
    const s = m.student(i.student_id)
    g(s ? sourceOf(m, s) : "").revenue += Number(i.amount) || 0
  }
  const total = { posts: 0, views: 0, inter: 0, cost: 0, leads: 0, won: 0, revenue: 0 }
  for (const o of G.values()) for (const k of Object.keys(total) as (keyof G)[]) total[k] += o[k]
  const knownRevenue = [...G.entries()].filter(([k]) => k !== "Chưa rõ").reduce((x, [, o]) => x + o.revenue, 0)
  const byPlatform = [...G.entries()].sort((x, y) => y[1].won - x[1].won || y[1].leads - x[1].leads)
  return { posts, newLeads, won, byPlatform, total, knownRevenue, noSource: newLeads.filter((l) => !l.source).length }
}
