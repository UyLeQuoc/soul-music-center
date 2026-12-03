/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Lịch theo phòng: một ngày, mỗi phòng một cột, trục dọc là giờ. Khoảng trắng = phòng rảnh, để xếp lớp mới.
   Nhiều lớp cùng giờ trong một phòng nằm cạnh nhau (một phòng dạy được nhiều lớp, không báo trùng).
   Bấm một lớp là mở khung điểm danh (cùng khung với Lịch học / Điểm danh); ⋯ trên khối có đủ Đổi GV, Ghi chú, Sửa, Xoá. */
import { useState, type ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Card } from "@/components/common"
import { useNow } from "@/components/overview/use-now"
import { AttendancePanel, TeacherText, type Clash } from "@/components/schedule/class-rows"
import { ROOMS, subjectDot } from "@/lib/constants"
import { guestRows } from "@/lib/domain"
import { DAYS, DAYS_SHORT, timeToMin, vdShort } from "@/lib/format"
import { trialsIn } from "@/lib/trials"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

const NO_ROOM = "Chưa xếp phòng"
/** px mỗi phút: 1 giờ = 96px, đủ chỗ cho giờ, môn, học viên, GV */
const PPM = 96 / 60
const min = (t: string) => timeToMin(t) ?? 0
const hhmm = (x: number) => `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`

/** Xếp lớp chồng giờ trong cùng một phòng thành các làn cạnh nhau. */
function lanes(list: ClassRow[]) {
  const sorted = list.slice().sort((a, b) => min(a.start_time) - min(b.start_time) || min(a.end_time) - min(b.end_time))
  const out = new Map<string, { lane: number; of: number }>()
  let cluster: ClassRow[] = []
  let ends: number[] = []
  let clusterEnd = -1
  const flush = () => {
    for (const c of cluster) out.set(c.id, { ...out.get(c.id)!, of: ends.length })
    cluster = []
    ends = []
  }
  for (const c of sorted) {
    if (min(c.start_time) >= clusterEnd) flush()
    let lane = ends.findIndex((e) => e <= min(c.start_time))
    if (lane < 0) lane = ends.push(0) - 1
    ends[lane] = min(c.end_time)
    clusterEnd = Math.max(clusterEnd, min(c.end_time))
    out.set(c.id, { lane, of: 1 })
    cluster.push(c)
  }
  flush()
  return out
}

export type RoomDay = { weekday: number; date: string; list: ClassRow[]; byClass: Map<string, Clash> }

export function RoomView({ days, room, menu, readOnly }: { days: RoomDay[]; room: string; menu?: (c: ClassRow, date: string) => ReactNode; readOnly?: boolean }) {
  const m = useM()
  const now = useNow()
  const [pick, setPick] = useState<number | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const cur = days.find((d) => d.weekday === pick) ?? days.find((d) => d.date === now.date) ?? days.find((d) => d.date > now.date) ?? days[0]
  if (!cur) return null
  const { list, date } = cur

  const used = [...new Set(list.map((c) => c.room || NO_ROOM))]
  const rooms = room ? [room] : readOnly ? used : [...ROOMS.filter((r) => used.includes(r) || r !== "Tại nhà"), ...used.filter((r) => !ROOMS.includes(r))]
  /* Chỉ vẽ từ giờ lớp sớm nhất tới giờ lớp muộn nhất trong ngày; ngoài khoảng đó mọi phòng đều trống. */
  const startMin = Math.min(...list.map((c) => Math.floor(min(c.start_time) / 60) * 60))
  const endMin = Math.max(startMin + 120, ...list.map((c) => Math.ceil(min(c.end_time) / 60) * 60))
  const hours = Array.from({ length: (endMin - startMin) / 60 + 1 }, (_, i) => startMin + i * 60)
  const height = (endMin - startMin) * PPM
  const isToday = date === now.date

  return (
    <Card className="overflow-hidden">
      {/* Chọn ngày trong tuần đang xem */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-border px-4 py-3 scrollbar-clean sm:px-5" role="tablist" aria-label="Ngày">
        {days.map((d) => {
          const on = d.weekday === cur.weekday
          return (
            <button
              key={d.weekday}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setPick(d.weekday)}
              className={cn(
                "flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-sm whitespace-nowrap transition-colors",
                on ? "border-primary bg-primary-light font-medium text-primary" : "border-border-strong bg-surface hover:bg-item-hover",
              )}
            >
              {DAYS_SHORT[d.weekday]} <span className="text-xs text-muted tabular-nums">{vdShort(d.date)}</span>
              <span className="text-xs text-muted tabular-nums">· {d.list.length}</span>
            </button>
          )
        })}
      </div>
      <p className="px-4 pt-3 text-sm text-pretty text-muted sm:px-5">
        {readOnly
          ? `${DAYS[cur.weekday]} ${vdShort(date)}: lịch dạy theo phòng.`
          : `${DAYS[cur.weekday]} ${vdShort(date)}: khoảng trắng là phòng rảnh (trước ${hhmm(startMin)} và sau ${hhmm(endMin)} mọi phòng đều trống). Bấm vào lớp để điểm danh.`}
      </p>

      <div className="mt-3 overflow-x-auto scrollbar-clean">
        <div className="min-w-fit">
          {/* Đầu cột: tên phòng */}
          <div className="sticky top-0 z-10 flex border-y border-border bg-table-head text-sm font-medium">
            <div className="w-14 shrink-0" />
            {rooms.map((r) => (
              <div key={r} className="min-w-40 flex-1 border-l border-border px-2 py-2">
                {r === NO_ROOM ? <span className="text-muted">{r}</span> : `Phòng ${r}`}
                <span className="ml-1.5 text-xs font-normal text-muted tabular-nums">{list.filter((c) => (c.room || NO_ROOM) === r).length} lớp</span>
              </div>
            ))}
          </div>
          <div className="relative flex" style={{ height }}>
            {/* Trục giờ */}
            <div className="relative w-14 shrink-0">
              {hours.map((h) => (
                <span key={h} className="absolute right-2 -translate-y-1/2 text-xs text-muted tabular-nums" style={{ top: (h - startMin) * PPM }}>
                  {h === startMin ? "" : hhmm(h)}
                </span>
              ))}
            </div>
            {/* Vạch giờ */}
            {hours.map((h) => (
              <div key={h} className="pointer-events-none absolute right-0 left-14 border-t border-border" style={{ top: (h - startMin) * PPM }} aria-hidden />
            ))}
            {isToday && now.minutes > startMin && now.minutes < endMin ? (
              <div className="pointer-events-none absolute right-0 left-12 z-[5] flex items-center" style={{ top: (now.minutes - startMin) * PPM }} aria-hidden>
                <span className="size-2 rounded-full bg-primary" />
                <span className="h-0.5 flex-1 bg-primary/70" />
              </div>
            ) : null}
            {rooms.map((r) => {
              const inRoom = list.filter((c) => (c.room || NO_ROOM) === r)
              const lane = lanes(inRoom)
              return (
                <div key={r} className="relative min-w-40 flex-1 border-l border-border">
                  {inRoom.map((c) => {
                    const top = (min(c.start_time) - startMin) * PPM
                    const h = Math.max((min(c.end_time) - min(c.start_time)) * PPM - 3, 28)
                    const { lane: ln, of } = lane.get(c.id) ?? { lane: 0, of: 1 }
                    const clash = cur.byClass.get(c.id)
                    const names = [
                      ...c.student_ids.map((id) => m.student(id)?.name),
                      ...guestRows(m, date, c.id).flatMap((x) => x.student_ids.map((id) => (m.student(id) ? `${m.student(id)!.name} (bù)` : undefined))),
                      ...trialsIn(m, date, c.id).map((x) => `${x.lead.name} (thử)`),
                    ]
                      .filter(Boolean)
                      .join(", ")
                    const teacher = m.teacher(c.teacher_id)?.name
                    return (
                      <div
                        key={c.id}
                        className="absolute px-0.5"
                        style={{ top: top + 1.5, height: h, left: `${(ln * 100) / of}%`, width: `${100 / of}%` }}
                      >
                        <Popover open={openId === c.id} onOpenChange={(o) => setOpenId(o ? c.id : null)}>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              className={cn(
                                "group relative flex size-full cursor-pointer flex-col overflow-hidden rounded-lg border bg-surface py-1 pr-1 pl-2.5 text-left text-xs leading-4 shadow-[var(--elevation-card)] transition-colors hover:bg-item-hover",
                                clash?.teacher ? "border-[var(--warning)]/60" : "border-border-strong",
                              )}
                              aria-label={`${c.start_time}–${c.end_time} ${c.subject} ${names}, phòng ${r}${readOnly ? "" : ". Bấm để điểm danh"}`}
                            >
                              <span className={cn("absolute inset-y-0 left-0 w-1", subjectDot(c.subject))} aria-hidden />
                              <span className="flex items-center gap-1 font-medium tabular-nums">
                                {c.start_time}–{c.end_time}
                                {clash?.teacher ? <AlertTriangle className="size-3 text-[var(--warning)]" aria-label="Trùng giáo viên" /> : null}
                              </span>
                              <span className="truncate font-medium text-foreground/90">{c.subject}</span>
                              <span className={cn("text-muted", h >= 80 ? "line-clamp-2" : "truncate")}>{names || "Chưa có học viên"}</span>
                              {teacher && h >= 80 ? <span className="truncate text-muted">{teacher}</span> : null}
                            </button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-[min(92vw,30rem)] p-0">
                            <div className="flex items-start gap-2 border-b border-border px-4 py-2.5">
                              <p className="min-w-0 flex-1 text-sm">
                                <span className="font-semibold tabular-nums">
                                  {c.start_time}–{c.end_time}
                                </span>{" "}
                                · {c.subject} · Phòng {c.room || "—"}
                              </p>
                              {!readOnly && menu ? menu(c, date) : null}
                            </div>
                            {readOnly ? (
                              <div className="flex flex-col gap-1.5 px-4 py-3 text-sm">
                                <div className="flex items-center gap-2">
                                  <span className="shrink-0 text-xs text-muted">Giáo viên:</span>
                                  <TeacherText c={c} date={date} />
                                </div>
                                <p className="text-pretty">
                                  <span className="text-xs text-muted">Học viên: </span>
                                  {names || <span className="text-muted">Chưa có học viên</span>}
                                </p>
                                {c.note ? <p className="text-xs text-pretty text-muted">{c.note}</p> : null}
                              </div>
                            ) : (
                              <div className="max-h-[60vh] overflow-y-auto p-2">
                                <AttendancePanel c={c} date={date} onClose={() => setOpenId(null)} />
                              </div>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </Card>
  )
}
