/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Form buổi học (editCls của app cũ), dùng chung cho Lịch học và Điểm danh (Xếp học bù → Chọn ngày khác…).
   Lịch học bù = một dòng lớp is_makeup, chỉ hiện đúng makeup_date, tự rời lịch khi học viên đã học xong.
   Lớp nhóm: chọn học viên mới vào một ô thì chọn được "Học bù 1 buổi" riêng cho người đó (lớp vẫn lặp mỗi tuần):
   lưu thành lịch học bù học chung lớp này (meta.joins), hiện trong lớp đúng ngày đó.
   Trình độ lớp không nhập tay: lấy từ hồ sơ học viên. */
import { FormDialog, SearchSelect, type Option, type Values } from "@/components/form-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { MAX_GROUP, ROOMS, SUBJECTS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { classType, guestRows, levelShort, type Model } from "@/lib/domain"
import { DAYS, DAYS_SHORT, byName, parseDate, shiftDate, today, vdShort, WEEK_ORDER } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"
import { instrumentOf, rankTeachers } from "@/lib/staff-ops"

/** Học viên chọn được cho lớp: đang học (bảo lưu / nghỉ thì ẩn), nhưng vẫn giữ người đã có trong lớp đang sửa. */
const studentOptions = (m: Model, current?: ClassRow): Option[] =>
  m.students
    .filter((s) => !s.status || current?.student_ids.includes(s.id))
    .sort(byName)
    .map((s) => ({ value: s.id, label: s.name, hint: [s.level ? levelShort(s.level) : "", s.code].filter(Boolean).join(" · ") || undefined }))

/** 6 ngày học tới của thứ `weekday`, tính từ hôm nay. */
const nextDates = (weekday: number) => {
  const t = today()
  const first = shiftDate(t, (weekday - parseDate(t).getDay() + 7) % 7)
  return Array.from({ length: 6 }, (_, i) => shiftDate(first, i * 7))
}
const dayLabel = (d: string) => `${DAYS_SHORT[parseDate(d).getDay()]} ${vdShort(d)}`

/** Ô học viên của lớp: chọn người; người mới vào lớp nhóm chọn được "Học bù 1 buổi" và ngày học bù. */
function StudentSlot({ i, v, set, id, options, current }: { i: number; v: Values; set: (k: string, x: unknown) => void; id: string; options: Option[]; current?: ClassRow }) {
  const sid = String(v[`s${i}`] ?? "")
  const bu = String(v[`b${i}`] ?? "")
  const canMakeup = !!sid && v.kind !== "makeup" && classType({ subject: String(v.subject ?? "") }) === "g" && !current?.student_ids.includes(sid)
  const dates = nextDates(Number(v.weekday))
  const seg = (on: boolean) =>
    cn("h-7 cursor-pointer rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors", on ? "bg-primary-light text-primary" : "text-muted hover:bg-item-hover hover:text-foreground")
  return (
    <div className="flex flex-col gap-1.5">
      <SearchSelect
        id={id}
        value={sid}
        onChange={(x) => {
          set(`s${i}`, x)
          if (!x) set(`b${i}`, "")
        }}
        options={options}
        emptyLabel="— Trống —"
        placeholder="— Trống —"
      />
      {canMakeup ? (
        <>
          <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-border-strong p-0.5" role="group" aria-label={`Học viên ${i + 1} học cố định hay học bù`}>
            <button type="button" aria-pressed={!bu} className={seg(!bu)} onClick={() => set(`b${i}`, "")}>
              Học cố định
            </button>
            <button type="button" aria-pressed={!!bu} className={seg(!!bu)} onClick={() => set(`b${i}`, bu || dates[0])}>
              Học bù 1 buổi
            </button>
          </div>
          {bu ? (
            <Select value={bu} onValueChange={(d) => set(`b${i}`, d)}>
              <SelectTrigger className="h-9 w-full" aria-label={`Ngày học bù của học viên ${i + 1}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(dates.includes(bu) ? dates : [bu, ...dates]).map((d) => (
                  <SelectItem key={d} value={d}>
                    Học bù {dayLabel(d)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

/** Ô giáo viên của form lớp: gợi ý GV rảnh đúng giờ, dạy đúng môn (đề xuất của Hoan 02/12). */
function TeacherPick({ v, set, id, current }: { v: Values; set: (k: string, x: unknown) => void; id: string; current?: ClassRow }) {
  const m = useM()
  const makeup = v.kind === "makeup"
  const date = makeup && v.makeup_date ? String(v.makeup_date) : undefined
  const wd = date ? parseDate(date).getDay() : Number(v.weekday ?? 1)
  const start = String(v.start_time || "")
  const end = String(v.end_time || "")
  const ready = /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end)
  const fits = ready ? rankTeachers(m, { subject: String(v.subject ?? ""), weekday: wd, date, start, end, exclude: current?.id }) : []
  const fitOf = new Map(fits.map((f) => [f.t.id, f]))
  const list = ready ? fits.map((f) => f.t) : m.teachers.slice().sort(byName)
  const hint = (tid: string) => {
    const f = fitOf.get(tid)
    if (!f) return ""
    if (f.clash) return `trùng lớp ${f.clash.start_time} ${f.clash.subject}`
    const parts = [f.free ? `rảnh ${f.window}` : f.noSchedule ? "chưa báo lịch rảnh" : "không rảnh giờ này"]
    if (f.teaches) parts.push(`dạy ${instrumentOf(String(v.subject ?? ""))}`)
    return parts.join(" · ")
  }
  const best = fits.filter((f) => f.free && !f.clash).slice(0, 3)
  const cur = String(v.teacher_id ?? "")
  return (
    <div className="flex flex-col gap-2">
      <Select value={cur || "__empty"} onValueChange={(x) => set("teacher_id", x === "__empty" ? "" : x)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="— Chọn —" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__empty">— Chọn —</SelectItem>
          {list.map((t) => {
            const f = fitOf.get(t.id)
            return (
              <SelectItem key={t.id} value={t.id}>
                <span className="flex min-w-0 items-center gap-2">
                  <span>{t.name}</span>
                  {hint(t.id) ? (
                    <span className={cn("truncate text-xs", f?.clash ? "text-[var(--error-strong)]" : f?.free ? "text-[var(--success)]" : "text-muted")}>{hint(t.id)}</span>
                  ) : null}
                </span>
              </SelectItem>
            )
          })}
        </SelectContent>
      </Select>
      {best.length ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">Gợi ý:</span>
          {best.map((f) => (
            <button
              key={f.t.id}
              type="button"
              onClick={() => set("teacher_id", f.t.id)}
              aria-pressed={cur === f.t.id}
              className={cn(
                "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-xs transition-colors",
                cur === f.t.id ? "border-[var(--success)]/40 bg-[var(--success-bg)] font-medium text-[var(--success)]" : "border-border-strong hover:bg-button-hover",
              )}
            >
              {f.t.name} · rảnh {f.window}
              {f.teaches ? "" : " · chưa dạy môn này"}
            </button>
          ))}
        </div>
      ) : ready && fitOf.get(cur)?.clash ? (
        <p className="text-xs text-[var(--error-strong)]">GV này đã có lớp {fitOf.get(cur)!.clash!.start_time} cùng ngày.</p>
      ) : ready ? (
        <p className="text-xs text-muted">Chưa có GV nào báo rảnh trọn giờ này. Nhập lịch rảnh ở Giáo viên → Lịch rảnh.</p>
      ) : null}
    </div>
  )
}

function classFields(m: Model, current?: ClassRow) {
  const rooms = ROOMS.map((r) => ({ value: r, label: r }))
  if (current?.room && !ROOMS.includes(current.room)) rooms.push({ value: current.room, label: current.room })
  const sOpts = studentOptions(m, current)
  return [
    { key: "subject", label: "Môn học", type: "select" as const, required: true, options: SUBJECTS.map((s) => ({ value: s, label: s })), hint: "Môn có \"1/1\" là lớp 1 kèm 1 (1 học viên)." },
    ...[0, 1, 2, 3].map((i) => ({
      key: `s${i}`,
      label: `Học viên ${i + 1}`,
      half: true,
      render: ({ v, set, id }: { v: Values; set: (k: string, x: unknown) => void; id: string }) => <StudentSlot i={i} v={v} set={set} id={id} options={sOpts} current={current} />,
    })),
    {
      key: "kind",
      label: "Loại buổi học",
      type: "select" as const,
      options: [
        { value: "regular", label: "Lịch học chính thức (lặp lại mỗi tuần)" },
        { value: "makeup", label: "Lịch học bù (chỉ một ngày)" },
      ],
      hint: "Cả lớp học bù riêng một ngày (có lương GV), VD lớp 1/1. Một học viên học bù trong lớp nhóm thì chọn \"Học bù 1 buổi\" ngay ở ô học viên đó.",
    },
    { key: "weekday", label: "Thứ", type: "select" as const, required: true, options: WEEK_ORDER.map((d) => ({ value: String(d), label: DAYS[d] })), hidden: (v: Values) => v.kind === "makeup" },
    { key: "makeup_date", label: "Ngày học bù", type: "date" as const, required: true, hidden: (v: Values) => v.kind !== "makeup" },
    { key: "start_time", label: "Từ", type: "time" as const, required: true, half: true },
    { key: "end_time", label: "Đến", type: "time" as const, required: true, half: true },
    {
      key: "teacher_id",
      label: "Giáo viên",
      hint: "Xếp theo lịch rảnh GV đã báo và môn dạy: GV rảnh trọn giờ, dạy đúng môn, không trùng lớp đứng đầu. Chọn xong nhớ xác nhận lại với GV.",
      render: ({ v, set, id }: { v: Values; set: (k: string, x: unknown) => void; id: string }) => <TeacherPick v={v} set={set} id={id} current={current} />,
    },
    { key: "room", label: "Phòng", type: "select" as const, half: true, options: rooms },
    { key: "is_full", label: "Slot", type: "select" as const, options: [{ value: "0", label: "Còn nhận học viên" }, { value: "1", label: "Full slot — không nhận thêm" }], hidden: (v: Values) => v.kind === "makeup", advanced: true },
    { key: "note", label: "Ghi chú", advanced: true },
  ]
}

const initialValues = (c: ClassRow | null, prefill?: Values): Values =>
  c
    ? {
        subject: c.subject,
        ...Object.fromEntries([0, 1, 2, 3].map((i) => [`s${i}`, c.student_ids[i] ?? ""])),
        teacher_id: c.teacher_id ?? "",
        weekday: String(c.weekday),
        start_time: c.start_time,
        end_time: c.end_time,
        room: c.room,
        is_full: c.is_full ? "1" : "0",
        note: c.note,
        kind: c.is_makeup ? "makeup" : "regular",
        makeup_date: c.makeup_date ?? "",
      }
    : {
        subject: "Piano nhóm", s0: "", s1: "", s2: "", s3: "", teacher_id: "", weekday: "1",
        start_time: "17:00", end_time: "18:00", room: "Trong", is_full: "0", note: "", kind: "regular", makeup_date: "",
        ...prefill,
      }

/** Một dòng lịch học bù (cùng khuôn với form): chỉ đúng ngày `date`, thứ lấy theo ngày, không "full slot". */
export function makeupRow(x: { subject: string; student_ids: string[]; teacher_id: string | null; date: string; start_time: string; end_time: string; room: string; level?: string; note?: string; meta?: Record<string, unknown> }) {
  return {
    subject: x.subject,
    student_ids: x.student_ids,
    teacher_id: x.teacher_id,
    weekday: parseDate(x.date).getDay(),
    is_makeup: true,
    makeup_date: x.date,
    start_time: x.start_time,
    end_time: x.end_time,
    room: x.room,
    level: x.level ?? "",
    note: x.note ?? "",
    is_full: false,
    meta: x.meta ?? {},
  }
}

/** Thêm / sửa buổi học. `prefill` điền sẵn khi thêm mới (VD lịch học bù cho một học viên). */
export function ClassFormDialog({ open, onOpenChange, editing, prefill }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  editing: ClassRow | null
  prefill?: Values
}) {
  const m = useM()
  const mut = useMutations()
  const save = async (v: Values): Promise<string | void> => {
    const makeup = v.kind === "makeup"
    const slots = [0, 1, 2, 3].map((i) => ({ sid: String(v[`s${i}`] ?? ""), bu: makeup ? "" : String(v[`b${i}`] ?? "") })).filter((x) => x.sid)
    const sids = [...new Set(slots.filter((x) => !x.bu).map((x) => x.sid))]
    const guests = slots.filter((x) => x.bu && !sids.includes(x.sid))
    const subjectV = String(v.subject)
    if (classType({ subject: subjectV }) === "1" && sids.length > 1) return "Lớp 1 kèm 1 chỉ có 1 học viên"
    if (classType({ subject: subjectV }) !== "1" && sids.length > MAX_GROUP) return `Lớp nhóm tối đa ${MAX_GROUP} học viên (đang chọn ${sids.length})`
    if (String(v.end_time) <= String(v.start_time)) return "Giờ kết thúc phải sau giờ bắt đầu"
    const wrong = guests.find((x) => parseDate(x.bu).getDay() !== Number(v.weekday))
    if (wrong) return `Ngày học bù ${vdShort(wrong.bu)} không phải ${DAYS[Number(v.weekday)]}, chọn lại ngày học bù`
    const mdate = String(v.makeup_date ?? "")
    if (makeup && !mdate) return "Lịch học bù cần chọn Ngày học bù"
    const level = [...new Set(sids.map((id) => m.student(id)?.level).filter(Boolean).map((x) => levelShort(x!)))].join(" - ")
    const common = {
      subject: subjectV,
      student_ids: sids,
      teacher_id: String(v.teacher_id ?? "") || null,
      start_time: String(v.start_time),
      end_time: String(v.end_time),
      room: String(v.room ?? ""),
      level,
      note: String(v.note ?? ""),
    }
    const row = {
      ...((editing ?? {}) as Record<string, unknown>),
      ...(makeup
        ? makeupRow({ ...common, date: mdate, meta: editing?.meta ?? {} })
        : { ...common, weekday: Number(v.weekday), is_makeup: false, makeup_date: null, is_full: v.is_full === "1", meta: editing?.meta ?? {} }),
    }
    const saved = (await mut.save("classes", row as Record<string, unknown>, guests.length ? undefined : editing ? "Đã lưu buổi học" : makeup ? "Đã xếp lịch học bù" : "Đã thêm buổi học")) as { id: string }
    /* Học bù 1 buổi trong lớp nhóm: lịch học bù học chung lớp này, không gắn GV riêng (GV lớp đã có lương giờ đó). */
    const teacherName = m.teacher(common.teacher_id)?.name ?? ""
    for (const g of guests) {
      if (guestRows(m, g.bu, String(saved.id)).some((x) => x.student_ids.includes(g.sid))) continue
      await mut.save(
        "classes",
        makeupRow({
          subject: subjectV,
          student_ids: [g.sid],
          teacher_id: null,
          date: g.bu,
          start_time: common.start_time,
          end_time: common.end_time,
          room: common.room,
          level: m.student(g.sid)?.level ?? "",
          note: `Học bù chung lớp ${teacherName} ${common.start_time}`.replace(/\s+/g, " "),
          meta: { joins: String(saved.id) },
        }) as unknown as Record<string, unknown>,
        `Đã lưu buổi học, ${m.student(g.sid)?.name ?? "học viên"} học bù ${dayLabel(g.bu)}`,
      )
    }
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Sửa buổi học" : prefill?.kind === "makeup" ? "Xếp lịch học bù" : "Thêm buổi học"}
      fields={classFields(m, editing ?? undefined)}
      initial={initialValues(editing, prefill)}
      onSubmit={save}
      submitLabel={editing ? "Lưu buổi học" : prefill?.kind === "makeup" ? "Xếp học bù" : "Thêm buổi học"}
    />
  )
}
