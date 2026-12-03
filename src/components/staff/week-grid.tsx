/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Lưới lịch tuần (như bảng "LỊCH LÀM VIỆC" Hoan gửi): cột = thứ, hàng = 30 phút, mỗi ca là một khối màu
   "Vân (15h30-20h30)". Dùng chung cho lịch làm nhân viên và lịch rảnh giáo viên. Khối trùng giờ chia làn. */
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { toHHMM, toMin } from "@/lib/staff-ops"

export interface GridCol {
  label: string
  sub?: string
  today?: boolean
}
export interface GridBlock {
  key: string
  col: number
  start: string
  end: string
  title: ReactNode
  sub?: ReactNode
  /** Màu theo người (0..n) hoặc "busy" (GV đang dạy) */
  tone: number | "busy"
  /** Viền đứt: ca làm thay / thêm riêng ngày này */
  dashed?: boolean
  onClick?: () => void
  label?: string
}

/* Nền nhạt cho từng người, chữ luôn màu chữ thường (màu chỉ để phân biệt người). */
const TONES = [
  "bg-[#fbf0d4] border-[#e7cf8f]",
  "bg-[#e3ebfa] border-[#b9cbee]",
  "bg-[#e3f4ea] border-[#a9d8bc]",
  "bg-[#f8e3e3] border-[#e5b3b3]",
  "bg-[#ece6f6] border-[#c9bce4]",
  "bg-[#e2f2f4] border-[#a9d4da]",
  "bg-[#f6ebe0] border-[#dfc3a6]",
]
export const toneClass = (t: number | "busy") => (t === "busy" ? "bg-[repeating-linear-gradient(135deg,#efe8e2_0_6px,#e6ddd5_6px_12px)] border-[#d2c6ba]" : TONES[t % TONES.length])

const ROW = 22
const STEP = 30

/** Chia làn cho các khối trùng giờ trong một cột. */
function lanes(list: GridBlock[]) {
  const sorted = [...list].sort((a, b) => toMin(a.start) - toMin(b.start) || toMin(b.end) - toMin(a.end))
  const out = new Map<string, { lane: number; of: number }>()
  let group: GridBlock[] = []
  let groupEnd = -1
  let ends: number[] = []
  const flush = () => {
    const of = Math.max(1, ends.length)
    for (const b of group) out.set(b.key, { ...out.get(b.key)!, of })
    group = []
    ends = []
  }
  for (const b of sorted) {
    const s = toMin(b.start)
    if (s >= groupEnd) {
      flush()
      groupEnd = -1
    }
    let lane = ends.findIndex((e) => e <= s)
    if (lane < 0) lane = ends.push(0) - 1
    ends[lane] = toMin(b.end)
    groupEnd = Math.max(groupEnd, toMin(b.end))
    group.push(b)
    out.set(b.key, { lane, of: 1 })
  }
  flush()
  return out
}

export function WeekGrid({ cols, blocks, from = "08:00", to = "21:30", onCell, empty }: {
  cols: GridCol[]
  blocks: GridBlock[]
  from?: string
  to?: string
  /** Bấm vào ô trống: thêm lịch tại thứ / giờ đó */
  onCell?: (col: number, time: string) => void
  empty?: ReactNode
}) {
  const f = Math.min(toMin(from), ...blocks.map((b) => Math.floor(toMin(b.start) / STEP) * STEP))
  const t = Math.max(toMin(to), ...blocks.map((b) => Math.ceil(toMin(b.end) / STEP) * STEP))
  const rows = Array.from({ length: Math.max(1, (t - f) / STEP) }, (_, i) => f + i * STEP)
  const height = rows.length * ROW
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-border bg-table-head">
          <div />
          {cols.map((c, i) => (
            <div key={i} className={cn("px-1 py-2 text-center", c.today && "text-primary")}>
              <p className="text-xs font-semibold tracking-wide uppercase">{c.label}</p>
              {c.sub ? <p className="text-xs text-muted tabular-nums">{c.sub}</p> : null}
            </div>
          ))}
        </div>
        <div className="relative grid grid-cols-[64px_repeat(7,minmax(0,1fr))]" style={{ height }}>
          <div className="relative">
            {rows.map((r, i) => (
              <div key={r} className="absolute right-2 text-[11px] text-muted tabular-nums" style={{ top: Math.max(2, i * ROW - 7) }}>
                {r % 60 === 0 ? toHHMM(r) : ""}
              </div>
            ))}
          </div>
          {cols.map((c, ci) => {
            const mine = blocks.filter((b) => b.col === ci)
            // Giờ đang dạy phủ lên trên giờ rảnh (không chia làn), để khối rảnh vẫn rộng đủ đọc.
            const lane = lanes(mine.filter((b) => b.tone !== "busy"))
            return (
              <div key={ci} className={cn("relative border-l border-border", c.today && "bg-primary-light/60")}>
                {rows.map((r, i) => (
                  <button
                    key={r}
                    type="button"
                    tabIndex={onCell ? 0 : -1}
                    disabled={!onCell}
                    aria-label={onCell ? `Thêm lịch ${c.label} ${toHHMM(r)}` : undefined}
                    onClick={() => onCell?.(ci, toHHMM(r))}
                    className={cn(
                      "absolute inset-x-0 block border-t",
                      r % 60 === 0 ? "border-border" : "border-border/50",
                      onCell ? "cursor-pointer hover:bg-item-hover" : "cursor-default",
                    )}
                    style={{ top: i * ROW, height: ROW }}
                  />
                ))}
                {mine.map((b) => {
                  const busy = b.tone === "busy"
                  const l = lane.get(b.key) ?? { lane: 0, of: 1 }
                  const top = ((toMin(b.start) - f) / STEP) * ROW
                  const h = Math.max(ROW, ((toMin(b.end) - toMin(b.start)) / STEP) * ROW)
                  const Tag = b.onClick ? "button" : "div"
                  return (
                    <Tag
                      key={b.key}
                      {...(b.onClick ? { type: "button" as const, onClick: b.onClick, "aria-label": b.label } : {})}
                      className={cn(
                        "absolute z-[1] flex flex-col items-center justify-center overflow-hidden rounded-md border px-1 text-center text-foreground",
                        toneClass(b.tone),
                        b.dashed && "border-dashed border-2",
                        b.onClick && "cursor-pointer transition-[filter] hover:brightness-95",
                      )}
                      style={
                        busy
                          ? { top: top + 1, height: h - 2, left: 10, right: 10, zIndex: 2, boxShadow: "0 1px 3px rgb(0 0 0 / 0.12)" }
                          : { top: top + 1, height: h - 2, left: `calc(${(l.lane / l.of) * 100}% + 2px)`, width: `calc(${100 / l.of}% - 4px)` }
                      }
                    >
                      <span className="line-clamp-2 text-xs leading-tight font-semibold">{b.title}</span>
                      {b.sub && h >= ROW * 2 ? <span className="mt-0.5 line-clamp-2 text-[11px] leading-tight text-foreground/70">{b.sub}</span> : null}
                    </Tag>
                  )
                })}
              </div>
            )
          })}
          {!blocks.length && empty ? <div className="pointer-events-none absolute inset-0 flex items-center justify-center pl-16">{empty}</div> : null}
        </div>
      </div>
    </div>
  )
}
