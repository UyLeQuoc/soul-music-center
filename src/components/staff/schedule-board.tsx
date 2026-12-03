/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Lịch tuần của nhân viên (ca làm, làm thay, nghỉ) và giáo viên (giờ rảnh) — đề xuất của Hoan 02/12/2026.
   Lịch cố định lặp mỗi tuần; thay đổi một ngày (làm thay, nghỉ, thêm ca) chỉ ảnh hưởng đúng ngày đó. */
import { useState } from "react"
import { useSearchParams } from "react-router"
import { CalendarClock, Plus, Repeat2, Trash2, Undo2, UserX } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge, Card, DateNav } from "@/components/common"
import { FilterSelect } from "@/components/filter-bar"
import { FormDialog, type Values } from "@/components/form-dialog"
import { PersonAvatar } from "@/components/person-avatar"
import { STAFF_ROLES } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { live, onDate, onDay } from "@/lib/domain"
import { DAYS, DAYS_SHORT, byName, hoursFmt, shiftDate, today, vdShort, weekRange, WEEK_ORDER } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { changesOn, hShort, planOn, toMin, type PlanBlock } from "@/lib/staff-ops"
import type { Schedule } from "@/lib/types"
import { WeekGrid, toneClass, type GridBlock } from "./week-grid"
import { cn } from "@/lib/utils"

type Kind = "staff" | "teacher"
const WORD: Record<Kind, { block: string; add: string; person: string }> = {
  staff: { block: "ca làm", add: "Thêm lịch làm", person: "Nhân viên" },
  teacher: { block: "giờ rảnh", add: "Thêm giờ rảnh", person: "Giáo viên" },
}
const dur = (s: string, e: string) => Math.max(0, toMin(e) - toMin(s)) / 60

function usePeople(type: Kind) {
  const m = useM()
  if (type === "teacher") return m.teachers.slice().sort(byName).map((t) => ({ id: t.id, name: t.name, sub: "" }))
  const rank = (r: string) => (STAFF_ROLES.indexOf(r) + 10) % 10
  return live(m.db.staff)
    .slice()
    .sort((a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name, "vi"))
    .map((s) => ({ id: s.id, name: s.name, sub: s.role }))
}

export function ScheduleBoard({ type, lockPersonId }: { type: Kind; lockPersonId?: string }) {
  const m = useM()
  const mut = useMutations()
  const word = WORD[type]
  const allPeople = usePeople(type)
  const people = lockPersonId ? allPeople.filter((p) => p.id === lockPersonId) : allPeople
  const toneOf = new Map(people.map((p, i) => [p.id, i]))
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "(đã xoá)"
  const [params, setParams] = useSearchParams()
  const week = params.get("tuan") ?? today()
  const setWeek = (d: string) => setParams((p) => (p.set("tuan", d), p), { replace: true })
  const who = lockPersonId || (params.get("ai") ?? "")
  const setWho = (v: string) => setParams((p) => (v ? p.set("ai", v) : p.delete("ai"), p), { replace: true })
  const [w1, w2] = weekRange(week)
  const dates = WEEK_ORDER.map((_, i) => shiftDate(w1, i))
  const [form, setForm] = useState<{ row: Schedule | null; prefill?: Values } | null>(null)
  const [pick, setPick] = useState<{ b: PlanBlock; date: string } | null>(null)
  const kind: Schedule["kind"] = type === "staff" ? "work" : "free"

  const plans = dates.map((d) => planOn(m, type, d).filter((b) => !who || b.personId === who))
  const blocks: GridBlock[] = plans.flatMap((list, col) =>
    list.map((b) => ({
      key: b.key,
      col,
      start: b.start,
      end: b.end,
      tone: toneOf.get(b.personId) ?? 0,
      dashed: b.src !== "week",
      title: `${nameOf(b.personId)} (${hShort(b.start)}-${hShort(b.end)})`,
      sub: b.src === "cover" ? `làm thay ${nameOf(b.coverFor ?? "")}` : b.src === "date" ? "riêng ngày này" : undefined,
      label: `${nameOf(b.personId)} ${DAYS[WEEK_ORDER[col]]} ${b.start}–${b.end}`,
      onClick: () => setPick({ b, date: dates[col] }),
    })),
  )
  /* GV đang chọn: hiện thêm các lớp đang dạy (khối sọc) để thấy giờ rảnh còn trống. */
  if (type === "teacher" && who)
    dates.forEach((d, col) => {
      for (const c0 of m.classes)
        if (c0.teacher_id === who && onDay(c0, d)) {
          const c = onDate(m, d, c0)
          blocks.push({ key: `c-${c.id}-${d}`, col, start: c.start_time, end: c.end_time, tone: "busy", title: `Dạy ${c.subject}`, sub: `${hShort(c.start_time)}-${hShort(c.end_time)}` })
        }
    })

  const changes = dates.flatMap((d) =>
    changesOn(m, type, d)
      .filter((r) => (lockPersonId ? r.person_id === lockPersonId && r.kind !== "cover" : !who || r.person_id === who || r.cover_for === who))
      .map((r) => ({ d, r })),
  )
  const hoursBy = new Map<string, number>()
  for (const list of plans) for (const b of list) hoursBy.set(b.personId, (hoursBy.get(b.personId) ?? 0) + dur(b.start, b.end))

  const save = async (v: Values): Promise<string | void> => {
    const start = String(v.start_time)
    const end = String(v.end_time)
    if (toMin(end) <= toMin(start)) return "Giờ kết thúc phải sau giờ bắt đầu"
    const personId = lockPersonId || String(v.person_id)
    const base = { person_type: type, person_id: personId, start_time: start, end_time: end, kind, cover_for: "", note: String(v.note ?? ""), meta: {} }
    const r = form?.row
    if (r) {
      await mut.save(
        "schedules",
        {
          ...(r as unknown as Record<string, unknown>),
          ...base,
          meta: r.meta ?? {},
          kind: lockPersonId ? kind : r.kind,
          cover_for: lockPersonId ? "" : r.cover_for,
          weekday: r.on_date ? null : Number(v.weekday),
          on_date: r.on_date ? String(v.on_date) : null,
        },
        "Đã lưu",
      )
      return
    }
    if (v.repeat === "date") {
      if (!v.on_date) return "Chọn ngày"
      await mut.save("schedules", { ...base, weekday: null, on_date: String(v.on_date) }, `Đã thêm ${word.block}`)
      return
    }
    const days = (v.weekdays as string[]) ?? []
    if (!days.length) return "Chọn ít nhất một thứ"
    for (const d of days) await mut.save("schedules", { ...base, weekday: Number(d), on_date: null })
    toast.success(`Đã thêm ${word.block} ${days.length} thứ mỗi tuần`)
  }

  const initial = (): Values => {
    const r = form?.row
    if (r) return { person_id: lockPersonId || r.person_id, repeat: r.on_date ? "date" : "week", weekday: String(r.weekday ?? 1), weekdays: [], on_date: r.on_date ?? "", start_time: r.start_time, end_time: r.end_time, note: r.note }
    return { person_id: lockPersonId || who, repeat: "week", weekday: "1", weekdays: [], on_date: today(), start_time: type === "staff" ? "15:30" : "14:00", end_time: type === "staff" ? "20:30" : "20:00", note: "", ...form?.prefill }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <DateNav value={week} onChange={setWeek} step={7} todayLabel="Tuần này" label={`Tuần ${vdShort(w1)} – ${vdShort(w2)}`} />
        {!lockPersonId ? (
          <FilterSelect
            label={`Xem lịch của một ${word.person.toLowerCase()}`}
            allLabel={type === "staff" ? "Mọi nhân viên" : "Mọi giáo viên"}
            value={who}
            onChange={setWho}
            className="sm:w-48"
            options={people.map((p) => ({ value: p.id, label: p.name }))}
          />
        ) : null}
        <Button variant="default" className="sm:ml-auto" onClick={() => setForm({ row: null })}>
          <Plus /> {word.add}
        </Button>
      </div>

      <Card className="overflow-hidden">
        <WeekGrid
          cols={dates.map((d, i) => ({ label: DAYS[WEEK_ORDER[i]], sub: vdShort(d), today: d === today() }))}
          blocks={blocks}
          onCell={(col, time) =>
            setForm({ row: null, prefill: { weekdays: [String(WEEK_ORDER[col])], on_date: dates[col], start_time: time, end_time: `${String(Math.min(21, Number(time.slice(0, 2)) + (type === "staff" ? 5 : 3))).padStart(2, "0")}:${time.slice(3)}` } })
          }
          empty={
            <p className="rounded-lg bg-surface/90 px-3 py-2 text-sm text-muted">
              Chưa có {word.block} nào. Bấm “{word.add}” hoặc bấm vào ô trống trên lưới.
            </p>
          }
        />
      </Card>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {people
          .filter((p) => !who || p.id === who)
          .map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1.5">
              <span className={cn("size-3 rounded-sm border", toneClass(toneOf.get(p.id) ?? 0))} aria-hidden />
              {p.name}
              <span className="text-muted tabular-nums">{hoursFmt(hoursBy.get(p.id) ?? 0)} giờ/tuần này</span>
            </span>
          ))}
        {type === "teacher" && who ? (
          <span className="inline-flex items-center gap-1.5 text-muted">
            <span className={cn("size-3 rounded-sm border", toneClass("busy"))} aria-hidden /> Giờ đang dạy
          </span>
        ) : null}
        <span className="text-muted">{type === "teacher" ? "Khối viền đứt: giờ rảnh riêng một ngày." : "Khối viền đứt: làm thay hoặc riêng một ngày."}</span>
      </div>

      {changes.length ? (
        <Card className="overflow-hidden">
          <p className="border-b border-border px-4 py-3 text-sm font-semibold sm:px-5">Thay đổi trong tuần</p>
          <ul className="divide-y divide-border">
            {changes.map(({ d, r }) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
                <span className="w-24 shrink-0 text-muted tabular-nums">
                  {DAYS_SHORT[new Date(`${d}T00:00:00`).getDay()]} {vdShort(d)}
                </span>
                <span className="min-w-0 flex-1">
                  {r.kind === "cover" ? (
                    <>
                      <span className="font-medium">{nameOf(r.person_id)}</span> làm thay <span className="font-medium">{nameOf(r.cover_for)}</span>
                    </>
                  ) : (
                    <>
                      <span className="font-medium">{nameOf(r.person_id)}</span> {type === "staff" ? "nghỉ" : "không rảnh"}
                    </>
                  )}{" "}
                  <span className="text-muted tabular-nums">
                    {hShort(r.start_time)}–{hShort(r.end_time)}
                  </span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => void mut.trash("schedules", r.id, "thay đổi")}>
                  <Undo2 /> Huỷ
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <BlockDialog type={type} lockPersonId={lockPersonId} pick={pick} onClose={() => setPick(null)} people={people} nameOf={nameOf} onEdit={(row) => setForm({ row })} />

      <FormDialog
        open={!!form}
        onOpenChange={(o) => !o && setForm(null)}
        title={form?.row ? `Sửa ${word.block}` : word.add}
        description={type === "teacher" ? "Giờ GV báo rảnh để nhận lớp. Khi tạo lớp mới, GV rảnh đúng giờ được gợi ý trước." : undefined}
        fields={[
          { key: "person_id", label: word.person, type: "select", required: true, hidden: () => !!lockPersonId, options: people.map((p) => ({ value: p.id, label: p.sub ? `${p.name} (${p.sub})` : p.name })) },
          ...(form?.row
            ? []
            : [
                {
                  key: "repeat",
                  label: "Lặp lại",
                  type: "select" as const,
                  options: [
                    { value: "week", label: "Hằng tuần (lịch cố định)" },
                    { value: "date", label: "Chỉ một ngày" },
                  ],
                },
              ]),
          { key: "weekdays", label: "Các thứ trong tuần", type: "multi", required: true, options: WEEK_ORDER.map((d) => ({ value: String(d), label: DAYS_SHORT[d] })), hidden: (v) => !!form?.row || v.repeat === "date" },
          { key: "weekday", label: "Thứ", type: "select", options: WEEK_ORDER.map((d) => ({ value: String(d), label: DAYS[d] })), hidden: () => !form?.row || !!form.row.on_date },
          { key: "on_date", label: "Ngày", type: "date", required: true, hidden: (v) => (form?.row ? !form.row.on_date : v.repeat !== "date") },
          { key: "start_time", label: "Từ", type: "time", required: true, half: true },
          { key: "end_time", label: "Đến", type: "time", required: true, half: true },
          { key: "note", label: "Ghi chú", advanced: true },
        ]}
        initial={initial()}
        onSubmit={save}
        submitLabel={form?.row ? "Lưu" : word.add}
      />
    </div>
  )
}

/** Bấm một khối trên lưới: làm thay / nghỉ ngày đó, sửa hoặc xoá lịch cố định. */
function BlockDialog({ type, lockPersonId, pick, onClose, people, nameOf, onEdit }: {
  type: Kind
  lockPersonId?: string
  pick: { b: PlanBlock; date: string } | null
  onClose: () => void
  people: { id: string; name: string }[]
  nameOf: (id: string) => string
  onEdit: (row: Schedule) => void
}) {
  const mut = useMutations()
  const [sub, setSub] = useState("")
  if (!pick) return null
  const { b, date } = pick
  if (lockPersonId && (b.personId !== lockPersonId || b.src === "cover")) return null
  const day = `${DAYS[new Date(`${date}T00:00:00`).getDay()]} ${vdShort(date)}`
  const close = () => {
    setSub("")
    onClose()
  }
  const dated = (k: "off" | "cover", person: string, coverFor = "") =>
    mut.save("schedules", { person_type: type, person_id: person, weekday: null, on_date: date, start_time: b.start, end_time: b.end, kind: k, cover_for: coverFor, note: "", meta: {} })
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <PersonAvatar name={nameOf(b.personId)} seed={b.personId} size={28} />
            {nameOf(b.personId)}
          </DialogTitle>
          <DialogDescription className="tabular-nums">
            {day} · {hShort(b.start)}–{hShort(b.end)}
            {b.src === "cover" ? ` · làm thay ${nameOf(b.coverFor ?? "")}` : b.src === "date" ? " · riêng ngày này" : " · lịch cố định hằng tuần"}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          {b.src === "week" ? (
            <>
              {type === "staff" && !lockPersonId ? (
                <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <Repeat2 className="size-4" aria-hidden /> Người làm thay {day}
                  </p>
                  <div className="flex gap-2">
                    <Select value={sub} onValueChange={setSub}>
                      <SelectTrigger className="flex-1" aria-label="Chọn người làm thay">
                        <SelectValue placeholder="Chọn nhân viên…" />
                      </SelectTrigger>
                      <SelectContent>
                        {people
                          .filter((p) => p.id !== b.personId)
                          .map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="default"
                      disabled={!sub}
                      onClick={async () => {
                        await dated("cover", sub, b.personId)
                        toast.success(`${nameOf(sub)} làm thay ${nameOf(b.personId)} ${day}`)
                        close()
                      }}
                    >
                      Xếp làm thay
                    </Button>
                  </div>
                  <p className="text-xs text-muted">Chỉ đổi ngày này, các tuần khác giữ lịch cũ. Người làm thay check in bằng tên mình.</p>
                </div>
              ) : null}
              <Button
                variant="outline"
                className="justify-start"
                onClick={async () => {
                  await dated("off", b.personId)
                  toast.success(`${nameOf(b.personId)} ${type === "staff" ? "nghỉ" : "không rảnh"} ${day}`)
                  close()
                }}
              >
                <UserX /> {type === "staff" ? `Nghỉ ${day} (không ai làm thay)` : `Không rảnh ${day}`}
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    close()
                    onEdit(b.row)
                  }}
                >
                  <CalendarClock /> Sửa lịch cố định
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 text-[var(--error-strong)]"
                  onClick={async () => {
                    await mut.trash("schedules", b.row.id, "lịch cố định")
                    close()
                  }}
                >
                  <Trash2 /> Bỏ lịch cố định
                </Button>
              </div>
            </>
          ) : (
            <div className="flex gap-2">
              {b.src === "date" ? (
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    close()
                    onEdit(b.row)
                  }}
                >
                  <CalendarClock /> Sửa
                </Button>
              ) : null}
              <Button
                variant="outline"
                className="flex-1 text-[var(--error-strong)]"
                onClick={async () => {
                  const lbl = b.src === "cover" ? "lịch làm thay" : type === "teacher" ? "giờ rảnh ngày này" : "ca ngày này"
                  await mut.trash("schedules", b.row.id, lbl)
                  close()
                }}
              >
                <Undo2 /> {b.src === "cover" ? "Huỷ làm thay" : type === "teacher" ? "Xoá giờ rảnh ngày này" : "Xoá ca ngày này"}
              </Button>
            </div>
          )}
          {b.src === "week" ? <Badge className="self-start">Lịch cố định: mọi {DAYS[new Date(`${date}T00:00:00`).getDay()]}</Badge> : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
