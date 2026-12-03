/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Xếp học bù ngay ở Điểm danh: học viên nghỉ có phép → gợi ý tối đa 6 buổi cùng môn còn chỗ trong 14 ngày tới,
   bấm một lần là có lịch học bù (một dòng lớp is_makeup đúng ngày đó, như form Lịch học).
   Học bù "học chung" một lớp còn chỗ: không gắn GV riêng (GV lớp đó đã có lương giờ đó, gắn nữa là trả hai lần),
   ghi meta.joins = lớp học chung để Lịch học không báo trùng GV. Cần buổi riêng có GV thì "Chọn ngày khác…". */
import { useMemo, useState } from "react"
import { CalendarPlus, Check, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Badge } from "@/components/common"
import { PersonAvatar } from "@/components/person-avatar"
import { ClassFormDialog, makeupRow } from "@/components/schedule/class-form"
import { useMutations } from "@/lib/data"
import { classType, classesOn, guestRows, joinsOf, levelShort, sessionTeacherId, type Model } from "@/lib/domain"
import { DAYS_SHORT, byName, parseDate, searchKey, shiftDate, today, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { seatsOn } from "@/lib/trials"
import type { ClassRow } from "@/lib/types"

export { joinsOf }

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
      const free = seatsOn(m, d, c).free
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
      const saved = await addGuest(m, mut, s.c, s.date, studentId)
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

/** Tạo lịch học bù học chung lớp `host` ngày `date` cho một học viên (không gắn GV riêng). */
export async function addGuest(m: Model, mut: ReturnType<typeof useMutations>, host: ClassRow, date: string, studentId: string) {
  const t = m.teacher(sessionTeacherId(m, date, host))
  return mut.save(
    "classes",
    makeupRow({
      subject: host.subject,
      student_ids: [studentId],
      teacher_id: null,
      date,
      start_time: host.start_time,
      end_time: host.end_time,
      room: host.room,
      level: m.student(studentId)?.level ?? "",
      note: `Học bù chung lớp ${t?.name ?? ""} ${host.start_time}`.replace(/\s+/g, " "),
      meta: { joins: host.id },
    }) as unknown as Record<string, unknown>,
  )
}

/** Nút "+ Học bù" ở chân điểm danh lớp nhóm: thêm một học viên học bù riêng buổi này (lớp đủ chỗ vẫn thêm được). */
export function AddGuestButton({ host, date }: { host: ClassRow; date: string }) {
  const m = useM()
  const mut = useMutations()
  const [open, setOpen] = useState(false)
  if (host.is_makeup || classType(host) !== "g") return null
  const taken = new Set([...host.student_ids, ...guestRows(m, date, host.id).flatMap((x) => x.student_ids)])
  const pool = m.students.filter((s) => !s.status && !s.deleted_at && !taken.has(s.id)).sort(byName)
  const same = pool.filter((s) => s.subject === host.subject)
  const other = pool.filter((s) => s.subject !== host.subject)
  const pick = async (id: string) => {
    setOpen(false)
    const saved = await addGuest(m, mut, host, date, id)
    toast.success(`${m.student(id)?.name ?? "Học viên"} học bù buổi ${dayShort(date)} ${host.start_time}`, {
      action: { label: "Huỷ", onClick: () => void mut.trash("classes", String(saved.id), "lịch học bù") },
    })
  }
  const item = (s: (typeof pool)[number]) => (
    <CommandItem key={s.id} value={`${s.name} ${s.code} ${s.id}`} onSelect={() => void pick(s.id)}>
      <span className="min-w-0 flex-1 truncate">{s.name}</span>
      <span className="shrink-0 text-xs text-muted">{[s.level ? levelShort(s.level) : "", s.code].filter(Boolean).join(" · ")}</span>
    </CommandItem>
  )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost">
          <UserPlus /> Học bù
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <p className="border-b border-border px-3 py-2 text-xs text-pretty text-muted">
          Thêm học viên học bù riêng buổi {dayShort(date)}. Tuần sau tự rời lớp, không tính lương GV riêng.
        </p>
        <Command filter={(v, q) => (searchKey(v).includes(searchKey(q)) ? 1 : 0)}>
          <CommandInput placeholder="Gõ tên học viên, không cần dấu…" />
          <CommandList className="max-h-72">
            <CommandEmpty>Không tìm thấy</CommandEmpty>
            {same.length ? <CommandGroup heading={host.subject}>{same.map(item)}</CommandGroup> : null}
            {other.length ? <CommandGroup heading="Môn khác">{other.map(item)}</CommandGroup> : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
