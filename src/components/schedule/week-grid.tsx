/* Lưới tuần của Lịch học: cột là thứ, trục dọc là giờ, mỗi lớp là một khối đặt theo giờ học.
   Lớp trùng giờ cùng ngày chia đôi bề ngang cột. Lớp trùng phòng (trừ "Tại nhà") hoặc trùng GV trong ngày
   có viền cam và nhãn "Trùng phòng" / "Trùng GV". Bấm khối để sửa buổi học. */
import { useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle } from "lucide-react"
import { Card } from "@/components/common"
import { subjectDot } from "@/lib/constants"
import { capacity, freeSlots, isFull, sessionTeacherId, studentNames, type Model } from "@/lib/domain"
import { DAYS, timeToMin, today, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

const PX_PER_MIN = 1.2 // 72px mỗi giờ
/** Bề ngang tối thiểu một làn (một lớp trong cụm lớp trùng giờ). Ít hơn thì tên học viên không đọc được. */
const TRACK_MIN = 88
const minOf = (t: string) => timeToMin(t) ?? 0

export interface GridDay {
  weekday: number
  date: string
  list: ClassRow[]
}

interface Placed {
  c: ClassRow
  col: number
  cols: number
  roomClash: boolean
  teacherClash: boolean
}

/** Giáo viên thật sự đứng lớp ngày đó; null nếu lớp nghỉ (GV nghỉ, không có GV). */
function dayTeacher(m: Model, date: string, c: ClassRow) {
  const r = m.session(date, c.id)
  const off = !!r && r.teacher_status === "A" && (r.teacher_id ?? null) === (c.teacher_id ?? null)
  return { off, tid: off ? null : sessionTeacherId(m, date, c) }
}

const overlaps = (a: ClassRow, b: ClassRow) => minOf(a.start_time) < minOf(b.end_time) && minOf(b.start_time) < minOf(a.end_time)

/** Xếp cột cho các lớp trùng giờ: gom cụm chồng nhau, mỗi cụm chia đều bề ngang. */
function layoutDay(m: Model, date: string, list: ClassRow[]) {
  const sorted = list.slice().sort((a, b) => minOf(a.start_time) - minOf(b.start_time) || minOf(b.end_time) - minOf(a.end_time))
  const out: Placed[] = []
  let cluster: { c: ClassRow; col: number }[] = []
  let clusterEnd = -1
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((x) => x.col + 1))
    for (const x of cluster) out.push({ c: x.c, col: x.col, cols, roomClash: false, teacherClash: false })
    cluster = []
  }
  for (const c of sorted) {
    if (cluster.length && minOf(c.start_time) >= clusterEnd) flush()
    const used = new Set(cluster.filter((x) => minOf(x.c.end_time) > minOf(c.start_time)).map((x) => x.col))
    let col = 0
    while (used.has(col)) col++
    cluster.push({ c, col })
    clusterEnd = Math.max(clusterEnd, minOf(c.end_time))
  }
  if (cluster.length) flush()

  let roomPairs = 0
  let teacherPairs = 0
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const a = out[i]
      const b = out[j]
      if (!overlaps(a.c, b.c)) continue
      if (a.c.room && a.c.room === b.c.room && a.c.room !== "Tại nhà") {
        a.roomClash = b.roomClash = true
        roomPairs++
      }
      const ta = dayTeacher(m, date, a.c).tid
      const tb = dayTeacher(m, date, b.c).tid
      if (ta && ta === tb) {
        a.teacherClash = b.teacherClash = true
        teacherPairs++
      }
    }
  }
  const tracks = Math.max(1, ...out.map((p) => p.cols))
  return { placed: out, roomPairs, teacherPairs, tracks }
}

function Block({ p, date, top, onEdit }: { p: Placed; date: string; top: number; onEdit: (c: ClassRow) => void }) {
  const m = useM()
  const { c } = p
  const height = Math.max(28, (minOf(c.end_time) - minOf(c.start_time)) * PX_PER_MIN)
  const f = freeSlots(c)
  const full = isFull(c)
  const { off, tid } = dayTeacher(m, date, c)
  const sub = !off && !!(tid && c.teacher_id && tid !== c.teacher_id)
  const names = studentNames(m, c)
  const clash = p.roomClash || p.teacherClash
  const teacherName = m.teacher(tid)?.name
  return (
    <button
      type="button"
      onClick={() => onEdit(c)}
      title={[
        `${c.start_time}–${c.end_time} · ${c.subject}`,
        names || "Chưa có học viên",
        [c.room, off ? "GV nghỉ" : teacherName].filter(Boolean).join(" · "),
        clash ? [p.roomClash ? "Trùng phòng" : "", p.teacherClash ? "Trùng GV" : ""].filter(Boolean).join(", ") : "",
      ]
        .filter(Boolean)
        .join("\n")}
      style={{
        top,
        height,
        left: `calc(${(p.col / p.cols) * 100}% + 2px)`,
        width: `calc(${100 / p.cols}% - 4px)`,
      }}
      className={cn(
        "absolute flex cursor-pointer flex-col gap-px overflow-hidden rounded-lg border px-1.5 py-1 text-left text-xs leading-4 transition-colors",
        full ? "border-border-strong bg-background hover:bg-background-hover" : "border-border-strong bg-surface hover:bg-surface-hover",
        clash && "border-[var(--warning)]",
      )}
    >
      <span className="flex min-w-0 items-center gap-1 font-medium tabular-nums">
        <span className={cn("size-1.5 shrink-0 rounded-full", subjectDot(c.subject))} aria-hidden />
        <span className="shrink-0">{c.start_time}</span>
        {clash ? <AlertTriangle className="size-3 shrink-0 text-[var(--warning)]" aria-label="Lớp bị trùng" /> : null}
        {f > 0 ? (
          <span className="ml-auto min-w-0 truncate font-normal text-[var(--success)]">còn {f}</span>
        ) : (
          <span className="ml-auto min-w-0 truncate font-normal text-muted">{c.is_full && capacity(c) - c.student_ids.length > 0 ? "full" : "đầy"}</span>
        )}
      </span>
      <span className={cn("truncate font-medium", full ? "text-foreground/70" : "text-foreground")}>{names || <span className="font-normal text-muted">Chưa có HV</span>}</span>
      <span className="truncate text-muted">
        {c.room ? <span className={cn(p.roomClash && "font-medium text-[var(--warning)]")}>{c.room}</span> : null}
        {c.room ? " · " : ""}
        {off ? (
          <span className="text-[var(--warning)]">GV nghỉ</span>
        ) : (
          <span className={cn((sub || p.teacherClash) && "text-[var(--warning)]", p.teacherClash && "font-medium")}>{teacherName ?? "—"}</span>
        )}
      </span>
    </button>
  )
}

export function WeekGrid({ days, onEdit }: { days: GridDay[]; onEdit: (c: ClassRow) => void }) {
  const m = useM()
  const now = today()
  const layout = useMemo(() => days.map((d) => ({ ...d, ...layoutDay(m, d.date, d.list) })), [m, days])
  const all = days.flatMap((d) => d.list)
  const start = all.length ? Math.floor(Math.min(...all.map((c) => minOf(c.start_time))) / 60) * 60 : 8 * 60
  const end = all.length ? Math.ceil(Math.max(...all.map((c) => minOf(c.end_time))) / 60) * 60 : 21 * 60
  const total = (end - start) * PX_PER_MIN
  const hours = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60)
  const roomPairs = layout.reduce((a, d) => a + d.roomPairs, 0)
  const teacherPairs = layout.reduce((a, d) => a + d.teacherPairs, 0)
  /* Ngày nhiều lớp trùng giờ thì cột rộng hơn; dưới bề ngang tối thiểu thì lưới cuộn ngang trong card. */
  const cols = `3rem ${layout.map((d) => `minmax(${d.tracks * TRACK_MIN}px, ${d.tracks}fr)`).join(" ")}`
  const minWidth = 48 + layout.reduce((a, d) => a + d.tracks * TRACK_MIN, 0)
  const scroller = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => setOverflow(el.scrollWidth > el.clientWidth + 1))
    ro.observe(el)
    return () => ro.disconnect()
  }, [minWidth])

  return (
    <div className="flex flex-col gap-3">
      {roomPairs + teacherPairs ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-bg)] px-4 py-2.5 text-sm text-[var(--warning)]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="text-pretty">
            Tuần này có {[roomPairs ? `${roomPairs} cặp lớp trùng phòng` : "", teacherPairs ? `${teacherPairs} cặp lớp trùng giáo viên` : ""].filter(Boolean).join(" và ")} cùng giờ. Khối viền cam là lớp bị trùng, chữ cam là phòng hoặc GV bị trùng; bấm để sửa.
          </p>
        </div>
      ) : null}
      <Card className="overflow-hidden">
        {overflow ? <p className="border-b border-border px-4 py-2 text-xs text-muted sm:px-5">Kéo ngang trong lưới để xem đủ các ngày trong tuần.</p> : null}
        <div ref={scroller} className="overflow-x-auto">
          <div style={{ minWidth }}>
            <div className="grid border-b border-border-strong" style={{ gridTemplateColumns: cols }}>
              <span className="sticky left-0 z-20 bg-surface" />
              {days.map((d) => (
                <div key={d.weekday} className="min-w-0 border-l border-border px-2 py-2.5">
                  <p className={cn("truncate text-sm font-semibold", d.date === now && "text-primary")}>{DAYS[d.weekday]}</p>
                  <p className={cn("truncate text-xs tabular-nums", d.date === now ? "font-medium text-primary" : "text-muted")}>
                    {vdShort(d.date)} · {d.list.length} buổi
                  </p>
                </div>
              ))}
            </div>
            <div className="grid" style={{ gridTemplateColumns: cols }}>
              <div className="sticky left-0 z-20 bg-surface" style={{ height: total + 16 }}>
                {hours.map((h) => (
                  <span key={h} className="absolute right-2 -translate-y-1/2 text-xs text-muted tabular-nums" style={{ top: (h - start) * PX_PER_MIN + 8 }}>
                    {String(h / 60).padStart(2, "0")}:00
                  </span>
                ))}
              </div>
              {layout.map((d) => (
                <div key={d.weekday} className={cn("relative min-w-0 border-l border-border", d.date === now && "bg-primary-light/40")} style={{ height: total + 16 }}>
                  {hours.map((h) => (
                    <div key={h} className="absolute inset-x-0 border-t border-border-strong" style={{ top: (h - start) * PX_PER_MIN + 8 }} aria-hidden />
                  ))}
                  {hours.slice(0, -1).map((h) => (
                    <div key={`${h}-30`} className="absolute inset-x-0 border-t border-dashed border-border" style={{ top: (h + 30 - start) * PX_PER_MIN + 8 }} aria-hidden />
                  ))}
                  {d.placed.map((p) => (
                    <Block key={p.c.id} p={p} date={d.date} top={(minOf(p.c.start_time) - start) * PX_PER_MIN + 8} onEdit={onEdit} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}

