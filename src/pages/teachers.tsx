/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Giáo viên (vTea / editTea): đơn giá lương theo giờ, 1 kèm 1 và lớp nhóm.
   Quản trị viên thấy thêm tài khoản ngân hàng nhận lương (bảng riêng, RLS chỉ admin). */
import { useState } from "react"
import { GraduationCap, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, EmptyState, SearchInput, Table, Td, Th, Toolbar } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, NoMatch, ResultCount, useUrlFilters } from "@/components/filter-bar"
import { cleanPayee, PAYEE_FIELDS } from "@/components/finance/payee"
import { FormDialog, type Values } from "@/components/form-dialog"
import { RowActions } from "@/components/schedule/shared"
import { useAuth } from "@/lib/auth"
import { useMutations } from "@/lib/data"
import { byName, matches, money, phoneFmt } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Teacher } from "@/lib/types"
import { PersonAvatar } from "@/components/person-avatar"
import { Badge } from "@/components/common"
import { Segmented } from "@/components/schedule/shared"
import { ScheduleBoard } from "@/components/staff/schedule-board"
import { INSTRUMENTS, hasFreeSchedule, teacherSubjects } from "@/lib/staff-ops"
import { useSearchParams } from "react-router"

const FIELDS = [
  { key: "name", label: "Họ tên", required: true, placeholder: "VD: T. Hoan" },
  { key: "phone", label: "SĐT", type: "tel" as const },
  {
    key: "subjects",
    label: "Môn dạy",
    type: "multi" as const,
    options: [...INSTRUMENTS, "Trải nghiệm"].map((x) => ({ value: x, label: x })),
    hint: "Dùng để gợi ý GV khi tạo lớp mới. Để trống thì app lấy theo các lớp GV đang dạy.",
  },
  { key: "rate_1on1", label: "Lương/giờ dạy 1 kèm 1", type: "money" as const, half: true },
  { key: "rate_group", label: "Lương/giờ dạy lớp nhóm", type: "money" as const, half: true },
]

export default function TeachersPage() {
  const { isTeacher, profile } = useAuth()
  const m = useM()
  const [params, setParams] = useSearchParams()
  if (isTeacher) {
    const teacherId = profile?.teacher_id ?? ""
    if (!teacherId) {
      return (
        <Card>
          <EmptyState
            icon={GraduationCap}
            title="Tài khoản chưa được gắn với giáo viên nào. Nhờ quản trị viên gắn trong Tài khoản."
          />
        </Card>
      )
    }
    if (!m.teachers.some((t) => t.id === teacherId)) {
      return (
        <Card>
          <EmptyState
            icon={GraduationCap}
            title="Không tìm thấy giáo viên ở chi nhánh này"
            description="Kiểm tra lại chi nhánh đang chọn hoặc nhờ quản trị viên kiểm tra trong Tài khoản."
          />
        </Card>
      )
    }
    return <ScheduleBoard type="teacher" lockPersonId={teacherId} />
  }
  const view = params.get("xem") === "lich" ? "lich" : "ds"
  return (
    <div className="flex flex-col gap-4">
      <Segmented<"ds" | "lich">
        label="Chế độ xem"
        value={view}
        onChange={(v) => setParams((p) => (v === "lich" ? p.set("xem", "lich") : p.delete("xem"), p), { replace: true })}
        options={[
          { value: "ds", label: "Danh sách" },
          { value: "lich", label: "Lịch rảnh" },
        ]}
      />
      {view === "lich" ? <ScheduleBoard type="teacher" /> : <TeacherList />}
    </div>
  )
}

function TeacherList() {
  const m = useM()
  const mut = useMutations()
  /* Bộ lọc trên URL: ?q= (tên, SĐT) &mon= (môn đang dạy theo lịch). Link từ Tìm nhanh dùng luôn ?q=. */
  const f = useUrlFilters(["q", "mon"] as const)
  const q = f.get("q")
  const setQ = (v: string) => f.set("q", v)
  const mon = f.get("mon")
  const [editing, setEditing] = useState<Teacher | null | undefined>(undefined)
  const { isAdmin } = useAuth()
  const accOf = (id?: string) => (id ? m.db.payeeAccounts.find((x) => x.person_type === "teacher" && x.person_id === id) : undefined)

  const classCount = new Map<string, number>()
  for (const c of m.classes) if (c.teacher_id) classCount.set(c.teacher_id, (classCount.get(c.teacher_id) ?? 0) + 1)
  const subjectsOf = new Map<string, Set<string>>(m.teachers.map((t) => [t.id, new Set(teacherSubjects(m, t).list)]))
  const subjectCount = new Map<string, number>()
  for (const set of subjectsOf.values()) for (const x of set) subjectCount.set(x, (subjectCount.get(x) ?? 0) + 1)
  const list = m.teachers.filter((t) => (!mon || subjectsOf.get(t.id)?.has(mon)) && matches(q, t.name, t.phone)).sort(byName)

  const save = async (v: Values) => {
    const saved = await mut.save(
      "teachers",
      {
        ...((editing ?? {}) as Record<string, unknown>),
        name: String(v.name),
        phone: String(v.phone ?? ""),
        rate_1on1: Number(v.rate_1on1) || 0,
        rate_group: Number(v.rate_group) || 0,
        meta: { ...(editing?.meta ?? {}), subjects: Array.isArray(v.subjects) ? v.subjects : [] },
      },
      editing ? "Đã lưu giáo viên" : "Đã thêm giáo viên",
    )
    if (isAdmin) {
      const acc = cleanPayee(v)
      const old = accOf(editing?.id)
      const changed = acc.bank_code !== (old?.bank_code ?? "") || acc.account_no !== (old?.account_no ?? "") || acc.holder !== (old?.holder ?? "")
      if (changed && (acc.account_no || old)) await mut.setPayee("teacher", String((saved as { id?: string }).id), acc)
    }
  }

  return (
    <>
      <Toolbar>
        <FilterBar className="sm:flex-1">
          <SearchInput value={q} onChange={setQ} placeholder="Tìm giáo viên, SĐT…" className="col-span-2 sm:w-72 sm:shrink-0" />
          <FilterSelect
            label="Lọc theo môn dạy"
            allLabel="Mọi môn dạy"
            value={mon}
            onChange={(v) => f.set("mon", v)}
            className="col-span-2 sm:col-auto sm:w-44"
            options={[...subjectCount.keys()].sort().map((x) => ({ value: x, label: x, count: subjectCount.get(x) }))}
          />
          <ClearFilters show={f.active} onClear={f.clear} />
        </FilterBar>
        <Button variant="default" className="sm:ml-auto" onClick={() => setEditing(null)}>
          <Plus /> Thêm giáo viên
        </Button>
      </Toolbar>
      <ResultCount show={f.active} count={list.length} unit="giáo viên" />

      <Card className="overflow-hidden">
        {list.length ? (
          <>
            <div className="hidden sm:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Họ tên</Th>
                    <Th>SĐT</Th>
                    <Th>Môn dạy</Th>
                    <Th>Lịch rảnh</Th>
                    <Th align="right">Lương/giờ 1 kèm 1</Th>
                    <Th align="right">Lương/giờ nhóm</Th>
                    <Th align="right">Lớp theo lịch</Th>
                    <Th className="w-12">
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((t) => (
                    <tr key={t.id} className="[&:last-child>td]:border-b-0">
                      <Td className="font-medium">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <PersonAvatar name={t.name} seed={t.id} size={32} />
                          <span className="truncate">{t.name}</span>
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap tabular-nums">{t.phone ? phoneFmt(t.phone) : <span className="text-muted">—</span>}</Td>
                      <Td>
                        <SubjectsCell list={teacherSubjects(m, t)} />
                      </Td>
                      <Td>{hasFreeSchedule(m, t.id) ? <Badge tone="success">Đã báo</Badge> : <Badge tone="warning">Chưa báo</Badge>}</Td>
                      <Td align="right">{money(t.rate_1on1)}</Td>
                      <Td align="right">{money(t.rate_group)}</Td>
                      <Td align="right">{classCount.get(t.id) ?? 0}</Td>
                      <Td align="right">
                        <RowActions label={t.name} onEdit={() => setEditing(t)} onDelete={() => void mut.trash("teachers", t.id, "giáo viên")} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <ul className="divide-y divide-border sm:hidden">
              {list.map((t) => (
                <li key={t.id} className="flex items-start gap-3 px-4 py-3">
                  <PersonAvatar name={t.name} seed={t.id} size={40} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.name}</p>
                    <p className="truncate text-xs text-muted tabular-nums">
                      {t.phone ? phoneFmt(t.phone) : "Chưa có SĐT"} · {classCount.get(t.id) ?? 0} lớp
                    </p>
                    <p className="truncate text-xs text-muted">
                      {teacherSubjects(m, t).list.join(", ") || "Chưa có môn"} · {hasFreeSchedule(m, t.id) ? "đã báo lịch rảnh" : "chưa báo lịch rảnh"}
                    </p>
                    <p className="mt-1 text-xs text-muted tabular-nums">
                      1 kèm 1 <span className="text-foreground">{money(t.rate_1on1)}</span> · Nhóm <span className="text-foreground">{money(t.rate_group)}</span>
                    </p>
                  </div>
                  <RowActions label={t.name} onEdit={() => setEditing(t)} onDelete={() => void mut.trash("teachers", t.id, "giáo viên")} />
                </li>
              ))}
            </ul>
          </>
        ) : m.teachers.length ? (
          <NoMatch what="giáo viên nào" onClear={f.clear} />
        ) : (
          <EmptyState
            icon={GraduationCap}
            title="Chưa có giáo viên"
            description="Thêm giáo viên kèm đơn giá lương theo giờ để tính lương ở Báo cáo."
            action={
              <Button variant="default" onClick={() => setEditing(null)}>
                <Plus /> Thêm giáo viên
              </Button>
            }
          />
        )}
      </Card>

      <FormDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        title={editing ? "Sửa giáo viên" : "Thêm giáo viên"}
        fields={isAdmin ? [...FIELDS, ...PAYEE_FIELDS.map((f) => ({ ...f, advanced: true }))] : FIELDS}
        initial={{
          ...(editing
            ? { name: editing.name, phone: editing.phone, rate_1on1: editing.rate_1on1, rate_group: editing.rate_group, subjects: teacherSubjects(m, editing).list }
            : { name: "", phone: "", rate_1on1: 120000, rate_group: 150000, subjects: [] }),
          bank_code: accOf(editing?.id)?.bank_code ?? "",
          account_no: accOf(editing?.id)?.account_no ?? "",
          holder: accOf(editing?.id)?.holder ?? "",
        }}
        onSubmit={save}
        submitLabel={editing ? "Lưu giáo viên" : "Thêm giáo viên"}
      />
    </>
  )
}

function SubjectsCell({ list }: { list: { list: string[]; fromClasses: boolean } }) {
  if (!list.list.length) return <span className="text-muted">—</span>
  return (
    <span className="flex flex-wrap items-center gap-1" title={list.fromClasses ? "Lấy theo lớp đang dạy (chưa nhập ở hồ sơ GV)" : undefined}>
      {list.list.map((x) => (
        <Badge key={x} tone={list.fromClasses ? "neutral" : "primary"}>
          {x}
        </Badge>
      ))}
    </span>
  )
}
