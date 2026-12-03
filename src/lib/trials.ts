/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Học thử miễn phí cho khách tiềm năng (Hoan 02/12/2026): xếp vào lịch mà không phải tạo học viên mới,
   học xong tự rời lịch (buổi học thử chỉ hiện đúng ngày đó), khách vẫn giữ lịch sử "đã học thử".
   Lưu trong leads.meta.trials. Học chung một lớp nhóm còn chỗ: không tính thêm lương GV.
   Buổi riêng: một dòng lớp một ngày (is_makeup) không có học viên, gắn meta.trial_lead; GV có lương khi khách đến. */
import { classType, classesOn, freeSlots, guestRows, live, sessionTeacherId, type Model } from "./domain"
import { shiftDate } from "./format"
import { instrumentOf } from "./staff-ops"
import type { ClassRow, Lead } from "./types"

export interface Trial {
  id: string
  date: string
  /** Lớp học chung (hoặc dòng lớp buổi riêng) */
  class_id: string
  start: string
  end: string
  /** Buổi riêng (có dòng lớp riêng, GV có lương) */
  own?: boolean
  /** null: chưa điểm danh · true: có đến · false: không đến */
  came: boolean | null
  by: string
  at: string
}
export const trialsOf = (l: Lead): Trial[] => {
  const t = (l.meta as { trials?: unknown } | undefined)?.trials
  return Array.isArray(t) ? (t as Trial[]) : []
}
/** Khách học thử trong một buổi của lớp. */
export function trialsIn(m: Model, date: string, classId: string) {
  const out: { lead: Lead; trial: Trial }[] = []
  for (const l of live(m.db.leads)) for (const t of trialsOf(l)) if (t.date === date && t.class_id === classId) out.push({ lead: l, trial: t })
  return out
}
/** Buổi học thử sắp tới của một khách. */
export const nextTrial = (l: Lead, from: string) =>
  trialsOf(l)
    .filter((t) => t.date >= from)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))[0]

/** Tên mọi người học buổi đó (cố định + học bù học chung + khách học thử), để ô tìm kiếm tìm ra lớp. */
export function sessionNames(m: Model, date: string, c: ClassRow) {
  const ids = [...c.student_ids, ...(c.is_makeup ? [] : guestRows(m, date, c.id).flatMap((x) => x.student_ids))]
  return [...ids.map((id) => m.student(id)?.name ?? ""), ...trialsIn(m, date, c.id).map((x) => x.lead.name)].filter(Boolean)
}

/** Sĩ số đúng một buổi: học viên cố định + học bù học chung + khách học thử ngày đó. */
export function seatsOn(m: Model, date: string, c: ClassRow) {
  const guests = c.is_makeup ? 0 : guestRows(m, date, c.id).reduce((a, x) => a + x.student_ids.length, 0)
  const trials = trialsIn(m, date, c.id).length
  return { fixed: c.student_ids.length, guests, trials, total: c.student_ids.length + guests + trials, free: Math.max(0, freeSlots(c) - guests - trials) }
}

/** Lớp nhóm cùng nhạc cụ còn chỗ trong 14 ngày tới (trừ chỗ đã có học bù / học thử ngày đó). */
export function trialSlots(m: Model, subject: string, from: string, any = false) {
  const want = subject ? instrumentOf(subject) : ""
  const out: { date: string; c: ClassRow; free: number; teacherId: string | null }[] = []
  for (let i = 0; i < 14 && out.length < 8; i++) {
    const d = shiftDate(from, i)
    for (const c of classesOn(m, d)) {
      if (c.is_makeup || classType(c) !== "g") continue
      if (!any && want && instrumentOf(c.subject) !== want) continue
      const r = m.session(d, c.id)
      if (r?.teacher_status === "A" && (r.teacher_id ?? c.teacher_id) === c.teacher_id) continue
      const free = seatsOn(m, d, c).free
      if (free <= 0) continue
      out.push({ date: d, c, free, teacherId: sessionTeacherId(m, d, c) })
      if (out.length >= 8) break
    }
  }
  return out
}
