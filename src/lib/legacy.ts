/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Chuyển qua lại giữa file sao lưu JSON của app HTML cũ (biến `S`) và các bảng trong database.
   - fromLegacy: dùng cho script nhập lần đầu và nút "Khôi phục từ file" trong Cài đặt.
   - toLegacy:   nút "Tải file sao lưu" — file tải về mở lại được bằng app HTML cũ.
   Trường lạ (bản HTML mới thêm) không bị bỏ: nằm trong cột `meta` của từng dòng.
   Chỉ import tương đối + `import type` để Node chạy thẳng file .ts (scripts/import-legacy.ts). */
import type {
  AttendanceMark,
  Commission,
  MarketingEvent,
  PayeeAccount,
  AttendanceSession,
  ClassRow,
  Db,
  Expense,
  ExtraShift,
  Invoice,
  Lead,
  MarkStatus,
  Post,
  Settings,
  Staff,
  StaffRate,
  StaffShift,
  Student,
  Teacher,
  TeacherStatus,
} from "./types.ts"

type Obj = Record<string, unknown>

/* Mặc định in trên phiếu của bản HTML trong repo (khi file sao lưu chưa có các trường này). */
const LEGACY_DEFAULTS = {
  addr: "38 Đường D4, Jamona City, Quận 7, Tp.HCM",
  bk: "MB",
  ac: "0933769102",
  ah: "KIEU BA HOAN",
}

export const nfc = (v: unknown): string => String(v ?? "").normalize("NFC").trim()
const num = (v: unknown, d = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}
const date = (v: unknown): string | null => {
  const s = String(v ?? "").trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}
const time = (v: unknown, d: string): string => {
  const s = String(v ?? "").trim()
  const m = s.match(/^(\d{1,2}):(\d{2})/)
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : d
}
/** Giữ lại các khoá không thuộc danh sách đã biết. */
const rest = (o: Obj, known: string[]): Obj => {
  const r: Obj = {}
  for (const k of Object.keys(o)) if (!known.includes(k)) r[k] = o[k]
  return r
}
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : [])

export interface LegacyImport {
  settings: Partial<Settings>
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
  posts: Post[]
  expenses: Expense[]
  staffRates: StaffRate[]
  commissions: Commission[]
  payeeAccounts: PayeeAccount[]
  marketingEvents: MarketingEvent[]
  /** Khoá lấy lượt xem (dùng chung mọi chi nhánh) */
  integrations: { youtube_api_key: string; stats_url: string }
  /** Những gì bỏ qua vì trỏ tới dữ liệu đã bị xoá từ trước, kèm lý do. */
  skipped: string[]
  /** Những gì đã tự sửa (tên thừa ký tự…). */
  fixed: string[]
}

export function fromLegacy(S: Obj): LegacyImport {
  const skipped: string[] = []
  const fixed: string[] = []

  const known = ["name", "students", "teachers", "classes", "att", "inv", "extra", "shifts", "staff", "leads", "maker", "lateGrace", "lateX", "addr", "bk", "ac", "ah", "exp", "posts", "comm", "mka", "mkDone", "ytKey", "statUrl"]
  const settings: Partial<Settings> = {
    center_name: nfc(S.name) || "SOUL MUSIC CENTER",
    address: nfc(S.addr ?? LEGACY_DEFAULTS.addr),
    default_maker: nfc(S.maker),
    late_grace_min: num(S.lateGrace, 0),
    late_penalty_pct: num(S.lateX, 100),
    bank_code: nfc(S.bk ?? LEGACY_DEFAULTS.bk),
    bank_account: nfc(S.ac ?? LEGACY_DEFAULTS.ac),
    bank_holder: nfc(S.ah ?? LEGACY_DEFAULTS.ah),
    extra: rest(S, known),
  }

  const teachers: Teacher[] = arr(S.teachers).map((t) => ({
    id: String(t.id),
    name: nfc(t.name),
    phone: nfc(t.phone),
    rate_1on1: num(t.r1, 120000),
    rate_group: num(t.rg, 150000),
    meta: rest(t, ["id", "name", "phone", "r1", "rg", "bk", "ac", "ah"]),
  }))

  const staff: Staff[] = arr(S.staff).map((s) => ({
    id: String(s.id),
    name: nfc(s.name),
    phone: nfc(s.phone),
    role: nfc(s.role) || "Lễ tân",
    meta: rest(s, ["id", "name", "phone", "role", "rate", "cpn", "cpr", "bk", "ac", "ah"]),
  }))
  const staffRates: StaffRate[] = arr(S.staff)
    .filter((s) => num(s.rate) > 0 || num(s.cpn) > 0 || num(s.cpr) > 0)
    .map((s) => ({ staff_id: String(s.id), hourly_rate: num(s.rate), commission_new_pct: num(s.cpn), commission_renew_pct: num(s.cpr) }))
  const payee = (person_type: PayeeAccount["person_type"], p: Obj): PayeeAccount[] =>
    p.ac ? [{ person_type, person_id: String(p.id), bank_code: nfc(p.bk).toUpperCase(), account_no: nfc(p.ac).replace(/\s+/g, ""), holder: nfc(p.ah) }] : []
  const payeeAccounts: PayeeAccount[] = [...arr(S.teachers).flatMap((t) => payee("teacher", t)), ...arr(S.staff).flatMap((x) => payee("staff", x))]

  const leads: Lead[] = arr(S.leads).map((l) => ({
    id: String(l.id),
    seq: nfc(l.stt),
    name: nfc(l.name),
    phone: nfc(l.phone),
    parent: nfc(l.parent),
    subject: nfc(l.mon),
    status: nfc(l.status) || "Chưa phản hồi",
    advisor: nfc(l.adv),
    contact_date: date(l.date),
    follow_up_date: date(l.next),
    note: nfc(l.note),
    converted: !!num(l.conv),
    converted_date: date(l.cdate),
    source: nfc(l.src),
    meta: rest(l, ["id", "stt", "name", "phone", "parent", "mon", "status", "adv", "date", "next", "note", "conv", "cdate", "src"]),
  }))
  const leadIds = new Set(leads.map((l) => l.id))

  const students: Student[] = arr(S.students).map((s) => {
    let name = nfc(s.name)
    const clean = name.replace(/[`´]+/g, "").trim()
    if (clean !== name) {
      fixed.push(`Tên học viên "${name}" → "${clean}"`)
      name = clean
    }
    const lid = s.lid ? String(s.lid) : null
    return {
      id: String(s.id),
      name,
      phone: nfc(s.phone),
      parent: nfc(s.parent),
      subject: nfc(s.mon) || "Piano nhóm",
      level: nfc(s.lv) || "Basics",
      package_sessions: num(s.n, 8),
      package_fee: num(s.fee, 0),
      opening_balance: num(s.open, 0),
      code: nfc(s.code),
      code_manual: !!num(s.cm),
      reg_year: num(s.year) || null,
      lead_id: lid && leadIds.has(lid) ? lid : null,
      status: (s.status === "hold" || s.status === "left" ? s.status : "") as Student["status"],
      status_date: date(s.sdate),
      hold_until: date(s.hto),
      status_note: nfc(s.snote),
      held_class_ids: (Array.isArray(s.hcl) ? (s.hcl as unknown[]) : []).map(String),
      left_teacher_ids: (Array.isArray(s.ltid) ? (s.ltid as unknown[]) : []).map(String),
      source: nfc(s.src),
      referrer: nfc(s.ref),
      meta: rest(s, ["id", "name", "phone", "parent", "mon", "lv", "n", "fee", "open", "code", "cm", "year", "lid", "status", "sdate", "hto", "snote", "hcl", "ltid", "src", "ref"]),
    }
  })
  const studentIds = new Set(students.map((s) => s.id))
  const teacherIds = new Set(teachers.map((t) => t.id))
  const tid = (v: unknown) => (v && teacherIds.has(String(v)) ? String(v) : null)

  // Lịch học bù đã học xong (v8-1 chuyển sang mkDone) vẫn nhập để tính lương GV; app tự ẩn khỏi lịch.
  const classes: ClassRow[] = [...arr(S.classes), ...arr(S.mkDone)].map((c) => {
    const sids = (Array.isArray(c.sids) ? (c.sids as unknown[]) : []).map(String)
    const okSids = sids.filter((x) => studentIds.has(x))
    if (okSids.length !== sids.length) skipped.push(`Lớp ${String(c.id)}: bỏ ${sids.length - okSids.length} học viên không còn tồn tại`)
    return {
      id: String(c.id),
      subject: nfc(c.mon) || "Piano nhóm",
      student_ids: okSids,
      teacher_id: tid(c.tid),
      weekday: num(c.day, 1),
      start_time: time(c.from, "17:00"),
      end_time: time(c.to, "18:00"),
      room: nfc(c.room),
      level: nfc(c.lv),
      note: nfc(c.note),
      is_full: !!c.full,
      is_makeup: !!c.mk,
      makeup_date: date(c.mdate),
      meta: rest(c, ["id", "mon", "sids", "tid", "day", "from", "to", "room", "lv", "note", "full", "mk", "mdate"]),
    }
  })
  const classById = new Map(classes.map((c) => [c.id, c]))

  const sessions: AttendanceSession[] = []
  const marks: AttendanceMark[] = []
  const att = (S.att && typeof S.att === "object" ? S.att : {}) as Record<string, Obj>
  for (const [key, r] of Object.entries(att)) {
    const [d, cid] = key.split("|")
    const cls = classById.get(cid)
    if (!date(d) || !cls) {
      skipped.push(`Điểm danh ${key}: lớp không còn tồn tại`)
      continue
    }
    const t = (["", "P", "M", "A"].includes(String(r.t ?? "")) ? String(r.t ?? "") : "") as TeacherStatus
    const arrTime = r.arr ? time(r.arr, "") : ""
    const rTid = tid(r.tid)
    if (rTid !== cls.teacher_id || t || arrTime || Object.keys(rest(r, ["tid", "t", "s", "arr"])).length) {
      sessions.push({
        session_date: d,
        class_id: cid,
        teacher_id: rTid,
        teacher_status: t,
        arrival_time: arrTime,
        meta: rest(r, ["tid", "t", "s", "arr"]),
      })
    }
    const s = (r.s && typeof r.s === "object" ? r.s : {}) as Record<string, unknown>
    for (const [sid, v] of Object.entries(s)) {
      const st = String(v ?? "")
      if (!["P", "L", "A", "B"].includes(st)) continue
      if (!studentIds.has(sid)) {
        skipped.push(`Điểm danh ${key}: học viên ${sid} không còn tồn tại`)
        continue
      }
      marks.push({ session_date: d, class_id: cid, student_id: sid, status: st as MarkStatus })
    }
  }

  const invoices: Invoice[] = []
  for (const i of arr(S.inv)) {
    if (!studentIds.has(String(i.sid))) {
      skipped.push(`Phiếu ${String(i.id)}: học viên không còn tồn tại`)
      continue
    }
    invoices.push({
      id: String(i.id),
      student_id: String(i.sid),
      issue_date: date(i.date) ?? new Date().toISOString().slice(0, 10),
      kind: i.type === "renew" ? "renew" : "new",
      sessions: num(i.n),
      base_fee: num(i.base),
      discount_pct: num(i.disc),
      deduction: num(i.ded),
      amount: num(i.amt),
      paid: !!i.paid,
      paid_date: date(i.pdate),
      method: nfc(i.method),
      collector: nfc(i.col),
      maker: nfc(i.by),
      advisor: nfc(i.adv),
      note: nfc(i.note),
      meta: rest(i, ["id", "sid", "date", "type", "n", "base", "disc", "ded", "amt", "paid", "pdate", "method", "col", "by", "adv", "note"]),
    })
  }

  const extraShifts: ExtraShift[] = []
  for (const x of arr(S.extra)) {
    const t = tid(x.tid)
    if (!t || !date(x.date)) {
      skipped.push(`Ca khác ${String(x.id)}: thiếu giáo viên hoặc ngày`)
      continue
    }
    extraShifts.push({
      id: String(x.id),
      shift_date: date(x.date)!,
      teacher_id: t,
      kind: x.type === "1" ? "1" : "g",
      hours: num(x.h, 1),
      note: nfc(x.note),
      meta: rest(x, ["id", "date", "tid", "type", "h", "note"]),
    })
  }

  const staffIds = new Set(staff.map((s) => s.id))
  const staffShifts: StaffShift[] = []
  for (const x of arr(S.shifts)) {
    if (!staffIds.has(String(x.sid)) || !date(x.date)) {
      skipped.push(`Ca nhân viên ${String(x.id)}: thiếu nhân viên hoặc ngày`)
      continue
    }
    staffShifts.push({
      id: String(x.id),
      staff_id: String(x.sid),
      shift_date: date(x.date)!,
      shift: nfc(x.ca) || "Sáng",
      start_time: time(x.from, "08:00"),
      end_time: time(x.to, "12:00"),
      note: nfc(x.note),
      meta: rest(x, ["id", "sid", "date", "ca", "from", "to", "note"]),
    })
  }

  const posts: Post[] = arr(S.posts).map((x) => ({
    id: String(x.id),
    post_date: date(x.date) ?? new Date().toISOString().slice(0, 10),
    platform: nfc(x.platform) || "Khác",
    format: nfc(x.fmt),
    title: nfc(x.title),
    link: nfc(x.link),
    posted_by: nfc(x.by),
    views: num(x.views),
    interactions: num(x.inter),
    contacts: num(x.ld),
    cost: num(x.cost),
    stats_updated_at: num(x.upd) ? new Date(num(x.upd)).toISOString() : null,
    stats_error: nfc(x.err),
    stats_history: arr(x.hist).map((h) => ({ t: new Date(num(h.t)).toISOString(), v: num(h.v), i: num(h.i) })),
    meta: rest(x, ["id", "date", "platform", "fmt", "title", "link", "by", "views", "inter", "ld", "cost", "upd", "err", "hist"]),
  }))
  const expenses: Expense[] = arr(S.exp).map((x) => ({
    id: String(x.id),
    expense_date: date(x.date) ?? new Date().toISOString().slice(0, 10),
    category: nfc(x.cat) || "Khác",
    amount: num(x.amt),
    note: nfc(x.note),
    meta: rest(x, ["id", "date", "cat", "amt", "note"]),
  }))

  const staffIdSet = new Set(staff.map((x) => x.id))
  const commissions: Commission[] = arr(S.comm)
    .filter((x) => staffIdSet.has(String(x.sid)))
    .map((x) => ({
      id: String(x.id),
      staff_id: String(x.sid),
      commission_date: date(x.date) ?? new Date().toISOString().slice(0, 10),
      amount: num(x.amt),
      note: nfc(x.note),
      meta: rest(x, ["id", "sid", "date", "amt", "note"]),
    }))
  const marketingEvents: MarketingEvent[] = arr(S.mka).map((x) => ({
    id: String(x.id),
    event_date: date(x.date) ?? new Date().toISOString().slice(0, 10),
    type: nfc(x.type) || "Khác",
    name: nfc(x.name),
    place: nfc(x.place),
    cost: num(x.cost),
    attendees: num(x.ppl),
    contacts: num(x.ld),
    note: nfc(x.note),
    meta: rest(x, ["id", "date", "type", "name", "place", "cost", "ppl", "ld", "note"]),
  }))
  const integrations = { youtube_api_key: nfc(S.ytKey), stats_url: nfc(S.statUrl) }

  return { settings, teachers, staff, leads, students, classes, sessions, marks, invoices, extraShifts, staffShifts, posts, expenses, staffRates, commissions, payeeAccounts, marketingEvents, integrations, skipped, fixed }
}

/** Xuất đúng khuôn biến `S` của app HTML cũ. Dòng trong thùng rác không xuất. */
export function toLegacy(db: Db): Obj {
  const live = <T extends { deleted_at?: string | null }>(a: T[]) => a.filter((x) => !x.deleted_at)
  const att: Record<string, Obj> = {}
  const classTid = new Map(db.classes.map((c) => [c.id, c.teacher_id ?? ""]))
  const rec = (d: string, cid: string) =>
    (att[`${d}|${cid}`] ??= { tid: classTid.get(cid) ?? "", t: "", s: {} })
  for (const s of db.sessions) {
    const r = rec(s.session_date, s.class_id)
    Object.assign(r, s.meta, { tid: s.teacher_id ?? "", t: s.teacher_status })
    if (s.arrival_time) r.arr = s.arrival_time
  }
  for (const m of db.marks) (rec(m.session_date, m.class_id).s as Obj)[m.student_id] = m.status

  const st = db.settings
  return {
    ...st.extra,
    name: st.center_name,
    addr: st.address,
    maker: st.default_maker,
    lateGrace: String(st.late_grace_min),
    lateX: String(st.late_penalty_pct),
    bk: st.bank_code,
    ac: st.bank_account,
    ah: st.bank_holder,
    students: live(db.students).map((s) => ({
      ...s.meta, id: s.id, name: s.name, phone: s.phone, parent: s.parent, mon: s.subject, lv: s.level,
      n: s.package_sessions, fee: s.package_fee, open: s.opening_balance, code: s.code, cm: s.code_manual ? 1 : 0,
      year: s.reg_year ?? 0, ...(s.lead_id ? { lid: s.lead_id } : {}),
      ...(s.source ? { src: s.source } : {}),
      ...(s.referrer ? { ref: s.referrer } : {}),
      ...(s.status ? { status: s.status, sdate: s.status_date ?? "", snote: s.status_note, hcl: s.held_class_ids, ltid: s.left_teacher_ids } : {}),
      ...(s.hold_until ? { hto: s.hold_until } : {}),
    })),
    teachers: live(db.teachers).map((t) => {
      const acc = db.payeeAccounts.find((x) => x.person_type === "teacher" && x.person_id === t.id)
      return { ...t.meta, id: t.id, name: t.name, phone: t.phone, r1: t.rate_1on1, rg: t.rate_group, ...(acc ? { bk: acc.bank_code, ac: acc.account_no, ah: acc.holder } : {}) }
    }),
    classes: live(db.classes).map((c) => ({
      ...c.meta, id: c.id, mon: c.subject, sids: c.student_ids, tid: c.teacher_id ?? "", day: c.weekday,
      from: c.start_time, to: c.end_time, room: c.room, lv: c.level, note: c.note, full: c.is_full,
      ...(c.is_makeup ? { mk: "1", mdate: c.makeup_date ?? "" } : {}),
    })),
    comm: live(db.commissions).map((x) => ({ ...x.meta, id: x.id, sid: x.staff_id, date: x.commission_date, amt: x.amount, note: x.note })),
    mka: live(db.marketingEvents).map((x) => ({
      ...x.meta, id: x.id, date: x.event_date, type: x.type, name: x.name, place: x.place, cost: x.cost, ppl: x.attendees, ld: x.contacts, note: x.note,
    })),
    att,
    inv: live(db.invoices).map((i) => ({
      ...i.meta, id: i.id, sid: i.student_id, date: i.issue_date, type: i.kind, n: i.sessions, base: i.base_fee,
      disc: i.discount_pct, ded: i.deduction, amt: i.amount, paid: i.paid, pdate: i.paid_date ?? undefined,
      method: i.method, col: i.collector, by: i.maker, adv: i.advisor, note: i.note,
    })),
    extra: live(db.extraShifts).map((x) => ({ ...x.meta, id: x.id, date: x.shift_date, tid: x.teacher_id, type: x.kind, h: x.hours, note: x.note })),
    shifts: live(db.staffShifts).map((x) => ({
      ...x.meta, id: x.id, sid: x.staff_id, date: x.shift_date, ca: x.shift, from: x.start_time, to: x.end_time, note: x.note,
    })),
    staff: live(db.staff).map((s) => {
      const r = db.staffRates.find((x) => x.staff_id === s.id)
      const acc = db.payeeAccounts.find((x) => x.person_type === "staff" && x.person_id === s.id)
      return {
        ...s.meta, id: s.id, name: s.name, phone: s.phone, role: s.role,
        ...(r ? { rate: r.hourly_rate, cpn: r.commission_new_pct, cpr: r.commission_renew_pct } : {}),
        ...(acc ? { bk: acc.bank_code, ac: acc.account_no, ah: acc.holder } : {}),
      }
    }),
    posts: live(db.posts).map((x) => ({
      ...x.meta, id: x.id, date: x.post_date, platform: x.platform, fmt: x.format, title: x.title, link: x.link, by: x.posted_by,
      views: x.views, inter: x.interactions, ld: x.contacts, cost: x.cost,
      ...(x.stats_updated_at ? { upd: Date.parse(x.stats_updated_at) } : {}),
      ...(x.stats_error ? { err: x.stats_error } : {}),
      ...(x.stats_history?.length ? { hist: x.stats_history.map((h) => ({ t: Date.parse(h.t), v: h.v, i: h.i })) } : {}),
    })),
    exp: live(db.expenses).map((x) => ({ ...x.meta, id: x.id, date: x.expense_date, cat: x.category, amt: x.amount, note: x.note })),
    leads: live(db.leads).map((l) => ({
      ...l.meta, id: l.id, stt: l.seq, name: l.name, phone: l.phone, parent: l.parent, mon: l.subject, status: l.status,
      adv: l.advisor, date: l.contact_date ?? "", next: l.follow_up_date ?? "", note: l.note, conv: l.converted ? 1 : 0,
      ...(l.converted_date ? { cdate: l.converted_date } : {}),
      ...(l.source ? { src: l.source } : {}),
    })),
  }
}

/** Thứ tự ghi để không vướng khoá ngoại. */
export const IMPORT_ORDER = [
  ["teachers", "teachers"],
  ["staff", "staff"],
  ["leads", "leads"],
  ["students", "students"],
  ["classes", "classes"],
  ["invoices", "invoices"],
  ["extra_shifts", "extraShifts"],
  ["staff_shifts", "staffShifts"],
  ["staff_rates", "staffRates"],
  ["commissions", "commissions"],
  ["payee_accounts", "payeeAccounts"],
  ["posts", "posts"],
  ["marketing_events", "marketingEvents"],
  ["expenses", "expenses"],
  ["attendance_sessions", "sessions"],
  ["attendance_marks", "marks"],
] as const
