/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Nhân sự vận hành (đề xuất của Hoan 02/12/2026):
   - Lịch làm việc nhân viên / lịch rảnh giáo viên: dòng hằng tuần + dòng theo ngày (làm thay, nghỉ, thêm ca).
   - Nhân viên đang trong ca (máy lễ tân dùng chung một tài khoản: tên trên thẻ = người có ca lúc này).
   - Check in / check out ghi vào staff_shifts (giờ tính lương = phần nằm trong lịch; ở lại thêm tính riêng).
   - KPI tháng, việc cần làm, gợi ý GV rảnh khi xếp lớp. */
import { classType, live, onDate, onDay, type Model } from "./domain"
import { pad, today, timeToMin, weekRange, weekday } from "./format"
import type { ClassRow, Kpi, KpiKind, Schedule, Staff, StaffShift, Task, Teacher } from "./types"

/* ---------------- Giờ ---------------- */
export const toMin = (t?: string | null) => timeToMin(t) ?? 0
export const toHHMM = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
export const nowHHMM = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
/** "15:30" → "15h30", "08:00" → "8h" (như bảng lịch của Hoan) */
export const hShort = (t: string) => {
  const [h, m] = t.split(":").map(Number)
  return `${h}h${m ? pad(m) : ""}`
}
const overlaps = (a: { start_time: string; end_time: string }, b: { start_time: string; end_time: string }) =>
  toMin(a.start_time) < toMin(b.end_time) && toMin(b.start_time) < toMin(a.end_time)

/* ---------------- Lịch theo ngày ---------------- */
export interface PlanBlock {
  key: string
  personId: string
  start: string
  end: string
  /** week: lịch cố định · date: thêm riêng ngày này · cover: làm thay người khác */
  src: "week" | "date" | "cover"
  coverFor?: string
  row: Schedule
}

/** Ngày lịch cố định bắt đầu có hiệu lực (meta.from, không có thì ngày tạo). */
export const effectiveFrom = (r: Schedule) => String((r.meta as { from?: string } | undefined)?.from ?? r.created_at ?? "").slice(0, 10)

/** Lịch của mọi người (nhân viên hoặc giáo viên) trong một ngày, đã tính làm thay / nghỉ.
    strict: bỏ lịch cố định chưa có hiệu lực ngày đó (báo cáo vắng / trễ không tính ngược về trước khi lập lịch). */
export function planOn(m: Model, type: Schedule["person_type"], date: string, strict = false): PlanBlock[] {
  const wd = weekday(date)
  const rows = live(m.db.schedules ?? []).filter((r) => r.person_type === type)
  const dated = rows.filter((r) => r.on_date === date)
  const offs = dated.filter((r) => r.kind === "off")
  const covers = dated.filter((r) => r.kind === "cover")
  const out: PlanBlock[] = []
  for (const r of rows) {
    if (r.on_date || r.weekday !== wd || (r.kind !== "work" && r.kind !== "free")) continue
    if (strict && effectiveFrom(r) && date < effectiveFrom(r)) continue
    if (offs.some((o) => o.person_id === r.person_id && overlaps(o, r))) continue
    if (covers.some((c) => c.cover_for === r.person_id && overlaps(c, r))) continue
    out.push({ key: `${r.id}|${date}`, personId: r.person_id, start: r.start_time, end: r.end_time, src: "week", row: r })
  }
  for (const r of dated) {
    if (r.kind === "work" || r.kind === "free") out.push({ key: r.id, personId: r.person_id, start: r.start_time, end: r.end_time, src: "date", row: r })
    if (r.kind === "cover" && r.person_id) out.push({ key: r.id, personId: r.person_id, start: r.start_time, end: r.end_time, src: "cover", coverFor: r.cover_for, row: r })
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.personId.localeCompare(b.personId))
}

/** Dòng nghỉ / làm thay theo ngày của một người (để hiện "Vân nghỉ, Phước làm thay"). */
export function changesOn(m: Model, type: Schedule["person_type"], date: string) {
  return live(m.db.schedules ?? []).filter((r) => r.person_type === type && r.on_date === date && (r.kind === "off" || r.kind === "cover"))
}

/* ---------------- Chấm công (check in / check out) ---------------- */
export interface CheckInfo {
  /** Giờ bấm check in / check out thật */
  in: string
  out?: string
  /** Lịch lúc check in, "15:30-20:30" (giữ lại để báo cáo đúng dù sau này đổi lịch) */
  plan?: string
  /** Phút đi trễ so với lịch */
  late?: number
  /** Phút về sớm so với lịch */
  early_min?: number
  /** Phút ở lại thêm sau giờ lịch (tính riêng, làm căn cứ thưởng) */
  over?: number
  /** Xin về sớm: chờ quản trị viên xác nhận */
  early?: { status: "pending" | "ok" | "no"; at: string; reason: string; asked: string; by?: string }
}
export const checkOf = (x: StaffShift): CheckInfo | null => {
  const c = (x.meta as { ci?: CheckInfo } | undefined)?.ci
  return c && c.in ? c : null
}
export const isOpenShift = (x: StaffShift) => {
  const c = checkOf(x)
  return !!c && !c.out
}
export function shiftsOn(m: Model, date: string, staffId?: string) {
  return live(m.db.staffShifts).filter((x) => x.shift_date === date && (!staffId || x.staff_id === staffId))
}
/** Ca đang check in (chưa check out) hôm nay của một nhân viên. */
export const openShift = (m: Model, staffId: string, date = today()) => shiftsOn(m, date, staffId).find(isOpenShift)
export const shiftLabel = (start: string) => (toMin(start) < 12 * 60 ? "Sáng" : toMin(start) < 17 * 60 ? "Chiều" : "Tối")

/** Dòng staff_shifts khi bấm Check in. Giờ tính lương bắt đầu từ giờ lịch (đến sớm không tính), đến trễ thì từ giờ đến. */
export function checkInRow(staffId: string, date: string, at: string, block?: PlanBlock): Partial<StaffShift> {
  const start = block ? toHHMM(Math.max(toMin(at), toMin(block.start))) : at
  const late = block ? Math.max(0, toMin(at) - toMin(block.start)) : 0
  const ci: CheckInfo = { in: at, plan: block ? `${block.start}-${block.end}` : "", late }
  return {
    staff_id: staffId,
    shift_date: date,
    shift: shiftLabel(block?.start ?? at),
    start_time: start,
    // Chưa check out: giờ ra = giờ vào, nên bảng lương tính 0 giờ cho tới khi check out.
    end_time: start,
    note: block?.src === "cover" ? "Làm thay" : "",
    meta: { ci },
  }
}
export const planOf = (c: CheckInfo) => {
  const [s, e] = (c.plan ?? "").split("-")
  return s && e ? { start: s, end: e } : null
}
/** Thay đổi khi bấm Check out: giờ tính lương dừng ở giờ hết ca; phần ở lại thêm ghi riêng. */
export function checkOutChanges(x: StaffShift, at: string): Partial<StaffShift> {
  const c = checkOf(x) ?? { in: x.start_time }
  const p = planOf(c)
  const outMin = Math.max(toMin(at), toMin(x.start_time))
  const end = p ? Math.min(outMin, toMin(p.end)) : outMin
  const ci: CheckInfo = {
    ...c,
    out: at,
    over: p ? Math.max(0, outMin - toMin(p.end)) : 0,
    early_min: p ? Math.max(0, toMin(p.end) - outMin) : 0,
  }
  return { end_time: toHHMM(Math.max(end, toMin(x.start_time))), meta: { ...(x.meta ?? {}), ci } }
}
/** Phút cho phép bấm check out trước giờ hết ca mà không cần xin về sớm. */
export const EARLY_GRACE = 5
export function needsEarlyApproval(x: StaffShift, at: string) {
  const c = checkOf(x)
  const p = c && planOf(c)
  if (!p) return false
  return toMin(at) < toMin(p.end) - EARLY_GRACE && c?.early?.status !== "ok"
}
export const withEarly = (x: StaffShift, early: CheckInfo["early"]): Partial<StaffShift> => ({
  meta: { ...(x.meta ?? {}), ci: { ...(checkOf(x) ?? { in: x.start_time }), early } },
})

/* ---------------- Ai đang trong ca ---------------- */
export interface Duty {
  staff: Staff
  block?: PlanBlock
  shift?: StaffShift
  /** đang check in · có ca lúc này · có ca hôm nay (chưa tới / đã hết) */
  state: "in" | "now" | "today"
}
/** Nhân viên của ngày, người nên hiện trên thẻ đứng đầu: đang check in, rồi có ca lúc này (±30 phút), rồi ca gần nhất. */
export function dutyList(m: Model, date: string, nowMin: number): Duty[] {
  const staff = live(m.db.staff)
  const byId = new Map(staff.map((s) => [s.id, s]))
  const out = new Map<string, Duty>()
  for (const x of shiftsOn(m, date)) {
    const s = byId.get(x.staff_id)
    if (s && isOpenShift(x)) out.set(s.id, { staff: s, shift: x, state: "in" })
  }
  const blocks = planOn(m, "staff", date)
  const dist = (b: PlanBlock) => (nowMin < toMin(b.start) ? toMin(b.start) - nowMin : nowMin > toMin(b.end) ? nowMin - toMin(b.end) : 0)
  for (const b of [...blocks].sort((a, b) => dist(a) - dist(b))) {
    const s = byId.get(b.personId)
    if (!s) continue
    const cur = out.get(s.id)
    if (cur) {
      if (!cur.block) cur.block = b
      continue
    }
    const now = nowMin >= toMin(b.start) - 30 && nowMin <= toMin(b.end) + 30
    out.set(s.id, { staff: s, block: b, state: now ? "now" : "today" })
  }
  const rank = { in: 0, now: 1, today: 2 }
  const list = [...out.values()]
  return list.sort((a, b) => rank[a.state] - rank[b.state] || (a.block && b.block ? dist(a.block) - dist(b.block) : 0))
}
/** Tên người trong ca lúc này (người lập phiếu trên máy dùng chung). */
export function onDutyName(m: Model, date = today(), nowMin = toMin(nowHHMM())) {
  const d = dutyList(m, date, nowMin)[0]
  return d && d.state !== "today" ? d.staff.name : ""
}

/* ---------------- KPI ---------------- */
export const KPI_KINDS: { value: KpiKind; label: string; unit: string; money?: boolean; hint: string }[] = [
  { value: "revenue", label: "Doanh thu", unit: "đ", money: true, hint: "Học phí đã thu trong tháng (theo người tư vấn khi giao cho một nhân viên)" },
  { value: "new_students", label: "Học viên mới", unit: "học viên", hint: "Phiếu Đăng ký mới lập trong tháng" },
  { value: "renewals", label: "Gia hạn", unit: "phiếu", hint: "Phiếu Gia hạn đã thu trong tháng" },
  { value: "leads", label: "Khách tiềm năng", unit: "khách", hint: "Khách tiềm năng mới liên hệ trong tháng" },
  { value: "posts", label: "Bài đăng marketing", unit: "bài", hint: "Bài đăng trong tháng (theo người đăng)" },
]
export const kpiMeta = (k: KpiKind) => KPI_KINDS.find((x) => x.value === k) ?? KPI_KINDS[0]

/** Số đã đạt của một KPI trong tháng `ym`. Giao cho một nhân viên thì chỉ tính phần do người đó tư vấn / đăng. */
export function kpiActual(m: Model, kind: KpiKind, ym: string, staffName = "") {
  const mine = (who: string) => !staffName || who === staffName
  const inYm = (d?: string | null) => !!d && d.startsWith(ym)
  const inv = live(m.db.invoices)
  switch (kind) {
    case "revenue":
      return inv.filter((i) => i.paid && inYm(i.paid_date ?? i.issue_date) && mine(i.advisor)).reduce((a, i) => a + (Number(i.amount) || 0), 0)
    case "new_students":
      return new Set(inv.filter((i) => i.kind === "new" && inYm(i.issue_date) && mine(i.advisor) && m.student(i.student_id)).map((i) => i.student_id)).size
    case "renewals":
      return inv.filter((i) => i.kind === "renew" && i.paid && inYm(i.paid_date ?? i.issue_date) && mine(i.advisor || i.maker)).length
    case "leads":
      return live(m.db.leads).filter((l) => inYm(l.contact_date) && mine(l.advisor)).length
    case "posts":
      return live(m.db.posts).filter((p) => inYm(p.post_date) && mine(p.posted_by)).length
  }
}
export interface KpiProgress {
  kpi: Kpi
  actual: number
  pct: number
  /** Giao cho cả trung tâm */
  center: boolean
}
export function kpiProgress(m: Model, k: Kpi): KpiProgress {
  const s = k.staff_id ? live(m.db.staff).find((x) => x.id === k.staff_id) : undefined
  const actual = kpiActual(m, k.kind, k.month, s?.name ?? "")
  const target = Number(k.target) || 0
  return { kpi: k, actual, pct: target > 0 ? Math.round((actual / target) * 100) : 0, center: !k.staff_id }
}
/** KPI hiện trên thẻ của một nhân viên: KPI giao riêng, thiếu loại nào thì lấy KPI cả trung tâm. */
export function kpisFor(m: Model, staffId: string, ym: string) {
  const all = live(m.db.kpis ?? []).filter((k) => k.month === ym)
  const own = all.filter((k) => k.staff_id === staffId)
  const center = all.filter((k) => !k.staff_id && !own.some((o) => o.kind === k.kind))
  return [...own, ...center].map((k) => kpiProgress(m, k))
}

/* ---------------- Việc cần làm ---------------- */
export const TASK_TAGS = ["Tư vấn", "Học thử", "Báo giá", "Học phí", "Marketing", "Báo cáo", "Dọn dẹp", "Khác"]
export const REPEATS: { value: Task["repeat"]; label: string }[] = [
  { value: "", label: "Một lần" },
  { value: "day", label: "Hằng ngày" },
  { value: "week", label: "Trong tuần (lặp mỗi tuần)" },
  { value: "month", label: "Trong tháng (lặp mỗi tháng)" },
]
/** Khoá kỳ để đánh dấu xong: việc một lần = 'once', hằng ngày = ngày, trong tuần = thứ 2 của tuần, trong tháng = YYYY-MM. */
export function periodKey(t: Task, date: string) {
  if (t.repeat === "day") return date
  if (t.repeat === "week") return weekRange(date)[0]
  if (t.repeat === "month") return date.slice(0, 7)
  return "once"
}
export const isDone = (t: Task, date: string) => !!t.done?.[periodKey(t, date)]
/** Việc hiện trong ngày `date` cho nhân viên `staffId` (rỗng = mọi việc). Việc một lần quá hạn chưa xong vẫn hiện. */
export function tasksOn(m: Model, date: string, staffId = "") {
  return live(m.db.tasks ?? [])
    .filter((t) => !staffId || !t.staff_id || t.staff_id === staffId)
    .filter((t) => {
      if (t.due_date > date) return false
      if (t.repeat) return true
      return t.due_date === date || !isDone(t, date)
    })
    .sort((a, b) => Number(isDone(a, date)) - Number(isDone(b, date)) || (a.due_time || "99").localeCompare(b.due_time || "99") || a.title.localeCompare(b.title, "vi"))
}

/* ---------------- Giáo viên: môn dạy, lịch rảnh, gợi ý ---------------- */
export const INSTRUMENTS = ["Piano", "Guitar", "Drum", "Vocal", "Ukulele"]
export const instrumentOf = (subject: string) => INSTRUMENTS.find((i) => subject.toLowerCase().includes(i.toLowerCase())) ?? subject
/** Môn GV dạy: nhập ở hồ sơ GV; chưa nhập thì lấy theo các lớp đang dạy. */
export function teacherSubjects(m: Model, t: Teacher): { list: string[]; fromClasses: boolean } {
  const own = (t.meta as { subjects?: unknown })?.subjects
  if (Array.isArray(own) && own.length) return { list: own.map(String), fromClasses: false }
  const set = new Set<string>()
  for (const c of m.classes) if (c.teacher_id === t.id) set.add(instrumentOf(c.subject))
  return { list: [...set].sort(), fromClasses: true }
}
export const teaches = (m: Model, t: Teacher, subject: string) => {
  const want = instrumentOf(subject)
  return teacherSubjects(m, t).list.some((x) => x === want || x === subject)
}
/** Giờ rảnh của GV trong một thứ (lịch hằng tuần) hoặc một ngày cụ thể (có tính dòng theo ngày). */
export function freeBlocks(m: Model, teacherId: string, at: { weekday: number; date?: string }) {
  if (at.date) return planOn(m, "teacher", at.date).filter((b) => b.personId === teacherId)
  return live(m.db.schedules ?? [])
    .filter((r) => r.person_type === "teacher" && r.person_id === teacherId && r.kind === "free" && !r.on_date && r.weekday === at.weekday)
    .map((r) => ({ key: r.id, personId: r.person_id, start: r.start_time, end: r.end_time, src: "week" as const, row: r }))
}
export const hasFreeSchedule = (m: Model, teacherId: string) =>
  live(m.db.schedules ?? []).some((r) => r.person_type === "teacher" && r.person_id === teacherId && r.kind === "free")

/** Lớp của GV trùng giờ (cùng thứ; lịch học bù chỉ tính đúng ngày). */
export function teacherClash(m: Model, teacherId: string, at: { weekday: number; date?: string; start: string; end: string; exclude?: string }) {
  const slot = { start_time: at.start, end_time: at.end }
  return m.classes.find((c0) => {
    const c = at.date ? onDate(m, at.date, c0) : c0
    if (c.id === at.exclude || c.teacher_id !== teacherId || !overlaps(c, slot)) return false
    if (c.is_makeup) return !!at.date && c.makeup_date === at.date
    return at.date ? onDay(c, at.date) : c.weekday === at.weekday
  })
}

export interface TeacherFit {
  t: Teacher
  teaches: boolean
  /** Rảnh trọn giờ lớp theo lịch rảnh đã báo */
  free: boolean
  /** GV chưa báo lịch rảnh */
  noSchedule: boolean
  clash?: ClassRow
  score: number
  /** Giờ rảnh khớp nhất, để hiện "rảnh 15h–20h" */
  window?: string
}
/** Xếp GV cho một lớp mới: dạy đúng môn + rảnh trọn giờ + không trùng lớp lên đầu. */
export function rankTeachers(m: Model, at: { subject: string; weekday: number; date?: string; start: string; end: string; exclude?: string }): TeacherFit[] {
  const s = toMin(at.start)
  const e = toMin(at.end)
  return m.teachers
    .map((t) => {
      const blocks = freeBlocks(m, t.id, at)
      const fit = blocks.find((b) => toMin(b.start) <= s && toMin(b.end) >= e)
      const clash = teacherClash(m, t.id, at)
      const tc = !!at.subject && teaches(m, t, at.subject)
      const noSchedule = !hasFreeSchedule(m, t.id)
      const free = !!fit
      const score = (free ? 4 : 0) + (tc ? 2 : 0) - (clash ? 8 : 0) - (noSchedule ? 1 : 0)
      return { t, teaches: tc, free, noSchedule, clash, score, window: fit ? `${hShort(fit.start)}–${hShort(fit.end)}` : undefined }
    })
    .sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name, "vi"))
}

/* ---------------- Buổi đã dạy của GV ---------------- */
export const classKind = (c: ClassRow) => (classType(c) === "1" ? "1/1" : "Nhóm")
