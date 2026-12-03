/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Định dạng kiểu Việt Nam: tiền "1.600.000 đ", ngày dd/mm/yyyy, tuần bắt đầu Thứ 2, giờ 24h. */

export const pad = (n: number) => String(n).padStart(2, "0")

/** Date → "YYYY-MM-DD" theo giờ máy (không lệch múi giờ như toISOString). */
export const ds = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => ds(new Date())
export const thisMonth = () => today().slice(0, 7)
export const parseDate = (s: string) => new Date(`${s}T00:00:00`)
export const shiftDate = (s: string, n: number) => {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return ds(d)
}
export const weekday = (s: string) => parseDate(s).getDay()
/** [Thứ 2, Chủ nhật] của tuần chứa ngày s. */
export const weekRange = (s: string): [string, string] => {
  const k = (weekday(s) + 6) % 7
  return [shiftDate(s, -k), shiftDate(s, 6 - k)]
}
export const daysInMonth = (ym: string) => {
  const [y, m] = ym.split("-").map(Number)
  return new Date(y, m, 0).getDate()
}
export const shiftMonth = (ym: string, n: number) => {
  const [y, m] = ym.split("-").map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** "2026-11-30" → "30/11/2026"; rỗng → "" */
export const vd = (s?: string | null) => (s ? s.split("-").reverse().join("/") : "")
/** "2026-11-30" → "30/11" */
export const vdShort = (s?: string | null) => (s ? vd(s).slice(0, 5) : "")
/** "2026-11" → "Tháng 11/2026" */
export const vMonth = (ym: string) => `Tháng ${Number(ym.slice(5))}/${ym.slice(0, 4)}`

export const DAYS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"]
export const DAYS_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]
/** Thứ tự hiển thị: Thứ 2 → Chủ nhật */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]
export const dayLabel = (s: string) => DAYS[weekday(s)]

const moneyFmt = new Intl.NumberFormat("vi-VN")
export const money = (n: number | null | undefined) => `${moneyFmt.format(Math.round(Number(n) || 0))} đ`
export const num = (n: number | null | undefined) => moneyFmt.format(Number(n) || 0)
/** Số giờ gọn: 1 · 1,5 · 0,75 */
export const hoursFmt = (n: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(n)

/** Bỏ dấu tiếng Việt, đ → d. Dùng cho tìm kiếm và nội dung chuyển khoản. */
export const noAccent = (t: unknown) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")

/** Khoá tìm kiếm: không dấu, chữ thường, gộp khoảng trắng. "Thư" và "thu" khớp nhau. */
export const searchKey = (t: unknown) => noAccent(t).toLowerCase().replace(/\s+/g, " ").trim()
export const matches = (query: string, ...fields: unknown[]) => {
  const q = searchKey(query)
  if (!q) return true
  const hay = searchKey(fields.join(" "))
  return q.split(" ").every((w) => hay.includes(w))
}

const collator = new Intl.Collator("vi", { sensitivity: "base", numeric: true })
export const vnCompare = (a: string, b: string) => collator.compare(a, b)
export const byName = <T extends { name: string }>(a: T, b: T) => vnCompare(a.name, b.name)

/** Chuẩn hoá chữ trước khi lưu: NFC (gõ Telex/VNI khác máy ra cùng một chữ), bỏ khoảng trắng thừa. */
export const clean = (s: unknown) => String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim()

/** "0909123456" → "0909 123 456" (chỉ để hiển thị). */
export const phoneFmt = (p?: string | null) => {
  const s = String(p ?? "").trim()
  const d = s.replace(/\D/g, "")
  if (d.length === 10 && !s.includes(",")) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`
  return s
}

export const timeToMin = (t?: string | null): number | null => {
  const p = String(t ?? "").split(":")
  return p.length < 2 || p[0] === "" ? null : Number(p[0]) * 60 + Number(p[1])
}

export const initials = (name: string) => {
  const w = noAccent(name).replace(/[^A-Za-z0-9 ]/g, " ").split(" ").filter(Boolean)
  if (!w.length) return "?"
  return (w.length === 1 ? w[0].slice(0, 2) : w[0][0] + w[w.length - 1][0]).toUpperCase()
}
