/* Form buổi học (editCls của app cũ), dùng chung cho Lịch học và Điểm danh (Xếp học bù → Chọn ngày khác…).
   Lịch học bù = một dòng lớp is_makeup, chỉ hiện đúng makeup_date, tự rời lịch khi học viên đã học xong. */
import { FormDialog, type Option, type Values } from "@/components/form-dialog"
import { MAX_GROUP, ROOMS, SUBJECTS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { classType, type Model } from "@/lib/domain"
import { DAYS, byName, parseDate, WEEK_ORDER } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow } from "@/lib/types"

/** Học viên chọn được cho lớp: đang học (bảo lưu / nghỉ thì ẩn), nhưng vẫn giữ người đã có trong lớp đang sửa. */
const studentOptions = (m: Model, current?: ClassRow): Option[] =>
  m.students
    .filter((s) => !s.status || current?.student_ids.includes(s.id))
    .sort(byName)
    .map((s) => ({ value: s.id, label: s.name, hint: s.code || undefined }))

function classFields(m: Model, current?: ClassRow) {
  const rooms = ROOMS.map((r) => ({ value: r, label: r }))
  if (current?.room && !ROOMS.includes(current.room)) rooms.push({ value: current.room, label: current.room })
  const sOpts = studentOptions(m, current)
  return [
    { key: "subject", label: "Môn học", type: "select" as const, required: true, options: SUBJECTS.map((s) => ({ value: s, label: s })), hint: "Môn có \"1/1\" là lớp 1 kèm 1 (1 học viên)." },
    ...[0, 1, 2, 3].map((i) => ({ key: `s${i}`, label: `Học viên ${i + 1}`, type: "search" as const, half: true, options: sOpts, allowEmpty: "— Trống —", placeholder: "— Trống —" })),
    { key: "teacher_id", label: "Giáo viên", type: "select" as const, allowEmpty: "— Chọn —", options: m.teachers.slice().sort(byName).map((t) => ({ value: t.id, label: t.name })) },
    {
      key: "kind",
      label: "Loại buổi học",
      type: "select" as const,
      options: [
        { value: "regular", label: "Lịch học chính thức (lặp lại mỗi tuần)" },
        { value: "makeup", label: "Lịch học bù (chỉ một ngày)" },
      ],
      hint: "Lịch học bù chỉ hiện đúng ngày học bù, tự rời khỏi lịch khi các học viên đã học xong (vẫn tính lương GV).",
    },
    { key: "weekday", label: "Thứ", type: "select" as const, required: true, options: WEEK_ORDER.map((d) => ({ value: String(d), label: DAYS[d] })), hidden: (v: Values) => v.kind === "makeup" },
    { key: "makeup_date", label: "Ngày học bù", type: "date" as const, required: true, hidden: (v: Values) => v.kind !== "makeup" },
    { key: "start_time", label: "Từ", type: "time" as const, required: true, half: true },
    { key: "end_time", label: "Đến", type: "time" as const, required: true, half: true },
    { key: "room", label: "Phòng", type: "select" as const, half: true, options: rooms },
    { key: "level", label: "Trình độ", half: true, placeholder: "VD: NC1 - Basics", advanced: true },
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
        level: c.level,
        is_full: c.is_full ? "1" : "0",
        note: c.note,
        kind: c.is_makeup ? "makeup" : "regular",
        makeup_date: c.makeup_date ?? "",
      }
    : {
        subject: "Piano nhóm", s0: "", s1: "", s2: "", s3: "", teacher_id: "", weekday: "1",
        start_time: "17:00", end_time: "18:00", room: "Trong", level: "", is_full: "0", note: "", kind: "regular", makeup_date: "",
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
    const sids = [...new Set([0, 1, 2, 3].map((i) => String(v[`s${i}`] ?? "")).filter(Boolean))]
    const subjectV = String(v.subject)
    if (classType({ subject: subjectV }) === "1" && sids.length > 1) return "Lớp 1 kèm 1 chỉ có 1 học viên"
    if (classType({ subject: subjectV }) !== "1" && sids.length > MAX_GROUP) return `Lớp nhóm tối đa ${MAX_GROUP} học viên (đang chọn ${sids.length})`
    if (String(v.end_time) <= String(v.start_time)) return "Giờ kết thúc phải sau giờ bắt đầu"
    const makeup = v.kind === "makeup"
    const mdate = String(v.makeup_date ?? "")
    if (makeup && !mdate) return "Lịch học bù cần chọn Ngày học bù"
    const common = {
      subject: subjectV,
      student_ids: sids,
      teacher_id: String(v.teacher_id ?? "") || null,
      start_time: String(v.start_time),
      end_time: String(v.end_time),
      room: String(v.room ?? ""),
      level: String(v.level ?? ""),
      note: String(v.note ?? ""),
    }
    const row = {
      ...((editing ?? {}) as Record<string, unknown>),
      ...(makeup
        ? makeupRow({ ...common, date: mdate, meta: editing?.meta ?? {} })
        : { ...common, weekday: Number(v.weekday), is_makeup: false, makeup_date: null, is_full: v.is_full === "1", meta: editing?.meta ?? {} }),
    }
    await mut.save("classes", row, editing ? "Đã lưu buổi học" : makeup ? "Đã xếp lịch học bù" : "Đã thêm buổi học")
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
