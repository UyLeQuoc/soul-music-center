/* Xếp học bù ngay ở Điểm danh: học viên nghỉ có phép → gợi ý tối đa 6 buổi cùng môn còn chỗ trong 14 ngày tới,
   bấm một lần là có lịch học bù (một dòng lớp is_makeup đúng ngày đó, như form Lịch học).
   Học bù "học chung" một lớp còn chỗ: không gắn GV riêng (GV lớp đó đã có lương giờ đó, gắn nữa là trả hai lần),
   ghi meta.joins = lớp học chung để Lịch học không báo trùng phòng / GV. Cần buổi riêng có GV thì "Chọn ngày khác…". */
import { useMemo, useState } from "react"
import { CalendarPlus, Check } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Badge } from "@/components/common"
import { PersonAvatar } from "@/components/person-avatar"
import { ClassFormDialog, makeupRow } from "@/components/schedule/class-form"
import { useMutations } from "@/lib/data"
import { classesOn, freeSlots, sessionTeacherId, type Model } from "@/lib/domain"
import { DAYS_SHORT, parseDate, shiftDate, today, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"

/** Lớp mà một lịch học bù "học chung" (nếu có). */
export const joinsOf = (c: ClassRow) => (c.meta as { joins?: string } | null)?.joins

const dayShort = (d: string) => `${DAYS_SHORT[parseDate(d).getDay()]} ${vdShort(d)}`

function suggestions(m: Model, studentId: string, subject: string, from: string) {
  const out: { date: string; c: ClassRow; free: number; teacherId: string | null }[] = []
  for (let i = 0; i < 14 && out.length < 6; i++) {
    const d = shiftDate(from, i)
    for (const c of classesOn(m, d)) {
      if (c.is_makeup || c.subject !== subject || c.student_ids.includes(studentId)) continue
      const r = m.session(d, c.id)
      if (r?.teacher_status === "A" && (r.teacher_id ?? c.teacher_id) === c.teacher_id) continue // lớp nghỉ ngày đó
      // Chỗ đã có học viên học bù chung ngày đó cũng tính là đã dùng.
      const joined = m.classes.filter((x) => x.is_makeup && x.makeup_date === d && joinsOf(x) === c.id).reduce((a, x) => a + x.student_ids.length, 0)
      const free = freeSlots(c) - joined
      if (free <= 0) continue
      out.push({ date: d, c, free, teacherId: sessionTeacherId(m, d, c) })
      if (out.length >= 6) break
    }
  }
  return out
}

/** Dưới tên học viên nghỉ có phép: "Xếp học bù", hoặc "Bù T5 04/12 18:30" khi đã có lịch bù sắp tới. */
export function MakeupAction({ studentId, cls, date }: { studentId: string; cls: ClassRow; date: string }) {
  const m = useM()
  const mut = useMutations()
  const [open, setOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const student = m.student(studentId)
  const from = shiftDate(date > today() ? date : today(), 1)
  const booked = m.classes
    .filter((x) => x.is_makeup && x.makeup_date && x.makeup_date > date && x.student_ids.includes(studentId))
    .sort((a, b) => (a.makeup_date ?? "").localeCompare(b.makeup_date ?? "") || a.start_time.localeCompare(b.start_time))[0]
  const list = useMemo(() => (open ? suggestions(m, studentId, cls.subject, from) : []), [open, m, studentId, cls.subject, from])
  if (!student) return null

  if (booked)
    return (
      <Badge className="bg-gold/20 text-[#6b4e0f]">
        <Check className="size-3" aria-hidden /> Bù {dayShort(booked.makeup_date!)} {booked.start_time}
      </Badge>
    )

  const create = async (s: (typeof list)[number]) => {
    setBusy(`${s.date}|${s.c.id}`)
    try {
      const t = m.teacher(s.teacherId)
      const saved = await mut.save(
        "classes",
        makeupRow({
          subject: s.c.subject,
          student_ids: [studentId],
          teacher_id: null,
          date: s.date,
          start_time: s.c.start_time,
          end_time: s.c.end_time,
          room: s.c.room,
          level: student.level,
          note: `Học bù chung lớp ${t?.name ?? ""} ${s.c.start_time}`.replace(/\s+/g, " "),
          meta: { joins: s.c.id },
        }) as unknown as Record<string, unknown>,
      )
      setOpen(false)
      toast.success(`Đã xếp học bù cho ${student.name}: ${dayShort(s.date)} ${s.c.start_time}`, {
        action: { label: "Huỷ", onClick: () => void mut.trash("classes", String(saved.id), "lịch học bù") },
      })
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs font-medium text-primary hover:bg-primary-light">
            <CalendarPlus className="size-3.5" aria-hidden /> Xếp học bù
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="flex w-80 flex-col gap-2 p-3">
          <div>
            <p className="text-sm font-semibold">Học bù cho {student.name}</p>
            <p className="text-xs text-pretty text-muted">Lớp {cls.subject} còn chỗ trong 14 ngày tới. Học chung lớp, không tính lương GV riêng.</p>
          </div>
          {list.length ? (
            <ul className="flex flex-col gap-1">
              {list.map((s) => {
                const t = m.teacher(s.teacherId)
                const k = `${s.date}|${s.c.id}`
                return (
                  <li key={k}>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => void create(s)}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-border px-2.5 py-2 text-left text-sm transition-colors hover:bg-item-hover disabled:opacity-60"
                    >
                      <span className="w-[86px] shrink-0 font-medium tabular-nums">
                        {dayShort(s.date)}
                        <span className="block text-xs font-normal text-muted">{s.c.start_time}–{s.c.end_time}</span>
                      </span>
                      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-foreground/80">
                        {t ? <PersonAvatar name={t.name} seed={t.id} size={20} /> : null}
                        <span className="truncate">{t?.name ?? "Chưa có GV"}</span>
                      </span>
                      <Badge tone="success" className="shrink-0">
                        {busy === k ? "Đang xếp…" : `còn ${s.free}`}
                      </Badge>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-border-strong px-3 py-4 text-center text-sm text-pretty text-muted">
              Không có lớp {cls.subject} nào còn chỗ trong 14 ngày tới.
            </p>
          )}
          <Button
            size="sm"
            variant={list.length ? "ghost" : "default"}
            className="w-full"
            onClick={() => {
              setOpen(false)
              setFormOpen(true)
            }}
          >
            Chọn ngày khác…
          </Button>
        </PopoverContent>
      </Popover>
      {formOpen ? (
        <ClassFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          editing={null}
          prefill={{
            kind: "makeup",
            subject: cls.subject,
            s0: studentId,
            teacher_id: cls.teacher_id ?? "",
            makeup_date: from,
            start_time: cls.start_time,
            end_time: cls.end_time,
            room: cls.room,
            level: student.level,
          }}
        />
      ) : null}
    </>
  )
}
