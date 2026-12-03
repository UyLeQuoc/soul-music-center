/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Hẹn gọi lại: khách còn đang theo (Chưa phản hồi, Đang tư vấn) mà ngày hẹn đã tới hoặc đã qua. */
import { parseDate, today } from "@/lib/format"
import type { Lead } from "@/lib/types"

export const OPEN_STATUSES = ["Chưa phản hồi", "Đang tư vấn"]

export interface FollowUp {
  days: number
  label: string
  tone: "warning" | "danger"
}

export function followUp(l: Lead, now = today()): FollowUp | null {
  if (!OPEN_STATUSES.includes(l.status) || !l.follow_up_date || l.follow_up_date > now) return null
  const days = Math.round((parseDate(now).getTime() - parseDate(l.follow_up_date).getTime()) / 86_400_000)
  return days <= 0 ? { days: 0, label: "Hẹn hôm nay", tone: "warning" } : { days, label: `Quá hẹn ${days} ngày`, tone: "danger" }
}

/** Gấp lên đầu: quá hẹn lâu nhất → hẹn hôm nay → còn lại theo ngày liên hệ mới nhất, rồi số thứ tự. */
export function byUrgency(a: Lead, b: Lead) {
  const fa = followUp(a)
  const fb = followUp(b)
  if (fa || fb) {
    if (!fa) return 1
    if (!fb) return -1
    if (fa.days !== fb.days) return fb.days - fa.days
  }
  return (b.contact_date ?? "").localeCompare(a.contact_date ?? "") || (Number(b.seq) || 0) - (Number(a.seq) || 0)
}
