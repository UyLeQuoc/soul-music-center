/* Học viên — tra cứu gói học và số buổi còn lại; đăng ký mới (luồng 3 bước), nhập nhanh hồ sơ, sửa, tạo phiếu báo.
   Buổi còn lại = số buổi từ sổ cũ − buổi đã học (Có mặt, Không phép, Học bù) + buổi của các phiếu đã thu. */
import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { CalendarClock, ListChecks, MoreHorizontal, Pencil, Plus, Receipt, Trash2, UserPlus, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, Empty, EmptyState, SearchInput, Subject, Table, Td, Th, Toolbar, Tr } from "@/components/common"
import { FormDialog } from "@/components/form-dialog"
import { useMakeRenew } from "@/components/fees/invoice-forms"
import { Segmented } from "@/components/schedule/shared"
import { StudentLink, useStudentPanel } from "@/components/student-panel"
import { CourseReportDialog } from "@/components/students/course-report"
import { EnrollWizard } from "@/components/students/enroll-wizard"
import { StatusDialog, StudentStatusBadge } from "@/components/students/status"
import { LEVELS, SOURCES, SUBJECTS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { genCode } from "@/lib/domain"
import { DAYS_SHORT, byName, clean, matches, money, phoneFmt, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow, Student } from "@/lib/types"
import { cn } from "@/lib/utils"
import { PersonAvatar } from "@/components/person-avatar"
import { PlatformIcon } from "@/components/platform-icon"

function RowActions({ s, onEdit, onStatus, onReport }: { s: Student; onEdit: () => void; onStatus: () => void; onReport: () => void }) {
  const mut = useMutations()
  const makeRenew = useMakeRenew()
  const navigate = useNavigate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Thao tác với ${s.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Sửa học viên
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onStatus}>
          <CalendarClock /> Đổi trạng thái
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onReport}>
          <ListChecks /> Thống kê buổi học
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            const inv = await makeRenew(s.id)
            if (inv) navigate("/hoc-phi")
          }}
        >
          <Receipt /> Tạo phiếu báo
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("students", s.id, `học viên ${s.name}`)}>
          <Trash2 /> Xoá học viên
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const weekOrder = (d: number) => (d + 6) % 7
/** "T2 17:30 · T4 17:30" theo lịch cố định; lịch học bù ghi "Bù 06/12 11:00" ở cuối. */
const scheduleText = (cls: ClassRow[] | undefined) =>
  (cls ?? [])
    .slice()
    .sort(
      (a, b) =>
        Number(a.is_makeup) - Number(b.is_makeup) ||
        (a.is_makeup ? (a.makeup_date ?? "").localeCompare(b.makeup_date ?? "") : weekOrder(a.weekday) - weekOrder(b.weekday)) ||
        a.start_time.localeCompare(b.start_time),
    )
    .map((c) => (c.is_makeup && c.makeup_date ? `Bù ${vdShort(c.makeup_date)} ${c.start_time}` : `${DAYS_SHORT[c.weekday]} ${c.start_time}`))
    .join(" · ")

type StatusFilter = "active" | "low" | "hold" | "left" | "any"
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "active", label: "Đang học" },
  { value: "low", label: "Sắp hết buổi" },
  { value: "hold", label: "Bảo lưu" },
  { value: "left", label: "Nghỉ học" },
  { value: "any", label: "Tất cả" },
]

function Remaining({ n }: { n: number }) {
  return <span className={cn("font-semibold tabular-nums", n <= 1 && "text-[var(--error-strong)]")}>{n}</span>
}

export default function StudentsPage() {
  const m = useM()
  const mut = useMutations()
  const panel = useStudentPanel()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState("")
  const [subject, setSubject] = useState("")
  const [teacher, setTeacher] = useState("")
  const [status, setStatus] = useState<StatusFilter>("active")
  const [statusFor, setStatusFor] = useState<Student | null>(null)
  const [reportFor, setReportFor] = useState<string | null>(null)
  const [editing, setEditing] = useState<Student | null>(null)
  const [open, setOpen] = useState(false)
  const [enrolling, setEnrolling] = useState(false)

  const openForm = (s: Student | null) => {
    setEditing(s)
    setOpen(true)
  }

  /* Link từ Tìm nhanh / Hồ sơ học viên: ?sua=<id> mở form sửa, ?them=1 mở luồng Đăng ký học viên, ?q= điền sẵn ô tìm. */
  const sua = params.get("sua")
  const them = params.get("them")
  const qParam = params.get("q")
  useEffect(() => {
    if (!sua && !them && qParam === null) return
    if (sua) {
      const s = m.student(sua)
      if (s) openForm(s)
    } else if (them) setEnrolling(true)
    if (qParam !== null) setQ(qParam)
    setParams(
      (p) => {
        p.delete("sua")
        p.delete("them")
        p.delete("q")
        return p
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sua, them, qParam])

  const isLow = (s: Student) => !s.status && (m.remaining.get(s.id) ?? 0) <= 1
  const statusOk = (s: Student) =>
    status === "any" ? true : status === "active" ? !s.status : status === "low" ? isLow(s) : s.status === status
  const byTeacher = useMemo(() => {
    if (!teacher) return null
    return new Set(m.classes.filter((c) => c.teacher_id === teacher).flatMap((c) => c.student_ids))
  }, [m.classes, teacher])
  const filtered = m.students.filter(
    (s) => (!subject || s.subject === subject) && (!byTeacher || byTeacher.has(s.id)) && matches(q, s.name, s.code, s.phone, s.parent, s.subject),
  )
  const statusCount: Record<StatusFilter, number> = {
    active: filtered.filter((s) => !s.status).length,
    low: filtered.filter(isLow).length,
    hold: filtered.filter((s) => s.status === "hold").length,
    left: filtered.filter((s) => s.status === "left").length,
    any: filtered.length,
  }
  const list = filtered.filter(statusOk).sort(byName)
  const subjects = useMemo(() => SUBJECTS.filter((x) => m.students.some((s) => s.subject === x)), [m.students])
  const teachers = useMemo(() => m.teachers.filter((t) => m.classes.some((c) => c.teacher_id === t.id)).sort(byName), [m.teachers, m.classes])
  const anyFilter = !!(subject || teacher || status !== "active")
  const clearFilters = () => {
    setSubject("")
    setTeacher("")
    setStatus("active")
  }

  const initial = editing
    ? { ...editing, reg_year: editing.reg_year ?? "", source: editing.source ?? "", referrer: editing.referrer ?? "" }
    : { name: "", phone: "", parent: "", subject: "Piano nhóm", source: "", referrer: "", reg_year: new Date().getFullYear(), level: "Basics", package_sessions: 8, package_fee: 0, opening_balance: 0, code: "" }

  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Tìm tên, mã, SĐT, phụ huynh…" className="sm:w-80" />
        <div className="flex gap-2 sm:ml-auto">
          <Button variant="ghost" onClick={() => openForm(null)} title="Chỉ nhập hồ sơ, không xếp lớp, không tạo phiếu (nhập dữ liệu cũ)">
            <Plus /> Nhập nhanh
          </Button>
          <Button variant="default" className="flex-1 sm:flex-none" onClick={() => setEnrolling(true)}>
            <UserPlus /> Đăng ký học viên
          </Button>
        </div>
      </Toolbar>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="hidden sm:block">
          <Segmented<StatusFilter>
            value={status}
            onChange={setStatus}
            label="Lọc học viên theo trạng thái"
            options={STATUS_FILTERS.map((f) => ({
              value: f.value,
              label: (
                <>
                  {f.label} <span className={cn("tabular-nums", f.value === "low" && statusCount.low ? "text-[var(--error-strong)]" : "text-foreground/70")}>{statusCount[f.value]}</span>
                </>
              ),
            }))}
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger className="w-fit sm:hidden" aria-label="Lọc học viên theo trạng thái">
            <span className="text-muted">Trạng thái:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label} · {statusCount[f.value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select value={subject || "__all"} onValueChange={(v) => setSubject(v === "__all" ? "" : v)}>
            <SelectTrigger className="w-full sm:w-40" aria-label="Lọc theo môn">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Tất cả môn</SelectItem>
              {subjects.map((x) => (
                <SelectItem key={x} value={x}>
                  {x}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={teacher || "__all"} onValueChange={(v) => setTeacher(v === "__all" ? "" : v)}>
            <SelectTrigger className="w-full sm:w-40" aria-label="Lọc theo giáo viên">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Tất cả GV</SelectItem>
              {teachers.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {anyFilter ? (
          <Button variant="ghost" onClick={clearFilters} className="w-fit">
            Xoá lọc
          </Button>
        ) : null}
      </div>

      <Card className="@container overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm text-muted sm:px-5">
          <span>
            <span className="font-medium text-foreground tabular-nums">{list.length}</span> học viên
            {list.length !== m.students.length ? ` trong ${m.students.length}` : ""}
          </span>
          <span className="ml-auto hidden text-xs sm:inline">Bấm vào dòng để xem hồ sơ</span>
        </div>

        {!list.length ? (
          <EmptyState
            icon={Users}
            title={m.students.length ? "Không có học viên khớp tìm kiếm" : "Chưa có học viên nào"}
            description={m.students.length ? "Thử gõ ít chữ hơn, không cần dấu." : "Thêm học viên đầu tiên, nhập số buổi còn lại theo sổ cũ."}
            action={
              m.students.length ? (
                <Button
                  onClick={() => {
                    setQ("")
                    clearFilters()
                  }}
                >
                  Xoá tìm kiếm
                </Button>
              ) : (
                <Button variant="default" onClick={() => setEnrolling(true)}>
                  <UserPlus /> Đăng ký học viên
                </Button>
              )
            }
          />
        ) : (
          <>
            {/* Từ sm: bảng */}
            <Table className="hidden sm:block">
              <thead>
                <tr>
                  <Th>Họ tên</Th>
                  <Th>Mã HV</Th>
                  <Th>Môn</Th>
                  <Th className="hidden @3xl:table-cell">Lịch học</Th>
                  <Th className="hidden @6xl:table-cell">Trình độ</Th>
                  <Th className="hidden @4xl:table-cell" align="right">
                    Gói
                  </Th>
                  <Th align="right">Còn lại</Th>
                  <Th className="w-12">
                    <span className="sr-only">Thao tác</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <Tr key={s.id} className="cursor-pointer" onClick={() => panel.open(s.id)}>
                    <Td className="w-full max-w-0 min-w-48">
                      <div className="flex min-w-0 items-center gap-3" title={[s.name, phoneFmt(s.phone), s.parent ? `PH: ${s.parent}` : ""].filter(Boolean).join(" · ")}>
                        <PersonAvatar name={s.name} seed={s.id} size={32} />
                        <div className="min-w-0">
                          <p className="flex min-w-0 items-center gap-1.5">
                            <StudentLink id={s.id} name={s.name} className="min-w-0" />
                            {s.status ? <StudentStatusBadge s={s} className="shrink-0" /> : null}
                          </p>
                          {s.phone || s.parent ? (
                            <p className="text-xs text-pretty text-muted">{[phoneFmt(s.phone), s.parent ? `PH: ${s.parent}` : ""].filter(Boolean).join(" · ")}</p>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td className="font-medium whitespace-nowrap tabular-nums">{s.code || <Empty />}</Td>
                    <Td className="whitespace-nowrap">
                      <Subject name={s.subject} />
                    </Td>
                    <Td className="hidden whitespace-nowrap text-muted tabular-nums @3xl:table-cell">{scheduleText(m.classesByStudent.get(s.id)) || <Empty />}</Td>
                    <Td className="hidden whitespace-nowrap @6xl:table-cell">{s.level || <Empty />}</Td>
                    <Td align="right" className="hidden whitespace-nowrap @4xl:table-cell">
                      {s.package_sessions} buổi · {money(s.package_fee)}
                    </Td>
                    <Td align="right">
                      <Remaining n={m.remaining.get(s.id) ?? 0} />
                    </Td>
                    <Td className="w-12 text-right" onClick={(e) => e.stopPropagation()}>
                      <RowActions s={s} onEdit={() => openForm(s)} onStatus={() => setStatusFor(s)} onReport={() => setReportFor(s.id)} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>

            {/* Dưới sm: danh sách dòng */}
            <ul className="divide-y divide-border sm:hidden">
              {list.map((s) => (
                <li key={s.id} className="flex items-start gap-3 px-4 py-3">
                  <PersonAvatar name={s.name} seed={s.id} size={40} className="mt-0.5" />
                  <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => panel.open(s.id)}>
                    <p className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-medium">{s.name}</span>
                      <StudentStatusBadge s={s} />
                    </p>
                    <p className="text-xs text-pretty text-muted">
                      {[s.code, s.parent ? `PH: ${s.parent}` : ""].filter(Boolean).join(" · ") || "—"}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      <Subject name={s.subject} className="min-w-0 text-muted" />
                      <span className="ml-auto shrink-0 text-muted">
                        còn <Remaining n={m.remaining.get(s.id) ?? 0} /> buổi
                      </span>
                    </div>
                  </button>
                  <RowActions s={s} onEdit={() => openForm(s)} onStatus={() => setStatusFor(s)} onReport={() => setReportFor(s.id)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Sửa học viên" : "Nhập nhanh hồ sơ học viên"}
        description={editing ? undefined : "Chỉ lưu hồ sơ (VD nhập học viên cũ). Học viên mới đăng ký thì dùng Đăng ký học viên để xếp lớp và tạo phiếu luôn."}
        initial={initial}
        fields={[
          { key: "name", label: "Họ tên", required: true },
          { key: "phone", label: "Số điện thoại", type: "tel", half: true },
          { key: "parent", label: "Phụ huynh", half: true, hint: "Anh chị em cùng phụ huynh thì ghi giống nhau để gộp phiếu" },
          { key: "source", label: "Nguồn học viên", type: "select", half: true, allowEmpty: "— Chưa rõ —", options: (editing?.source && !SOURCES.includes(editing.source) ? [...SOURCES, editing.source] : SOURCES).map((x) => ({ value: x, label: x, icon: <PlatformIcon name={x} /> })), hint: "Nền tảng hoặc kênh biết đến trung tâm" },
          { key: "referrer", label: "Người giới thiệu", half: true, placeholder: "Nếu có: tên HV, phụ huynh…" },
          { key: "subject", label: "Môn học", type: "select", half: true, options: SUBJECTS.map((x) => ({ value: x, label: x })) },
          { key: "level", label: "Trình độ", type: "select", half: true, options: LEVELS.map((x) => ({ value: x, label: x })) },
          { key: "package_sessions", label: "Số buổi mỗi gói", type: "number", half: true },
          { key: "package_fee", label: "Học phí mỗi gói", type: "money", half: true },
          { key: "reg_year", label: "Năm đăng ký học", type: "number", half: true, advanced: true },
          {
            key: "opening_balance",
            label: "Số buổi tồn từ sổ cũ",
            type: "number",
            half: true,
            hint: "App tự trừ theo điểm danh và cộng khi thu học phí",
            advanced: true,
          },
          { key: "code", label: "Mã học viên", half: true, hint: "Để trống thì tự tạo: chữ cái đầu tên - môn - năm", advanced: true },
        ]}
        onSubmit={async (v) => {
          const prev = editing?.code ?? ""
          const code = clean(v.code)
          const base: Student = {
            ...(editing ?? ({ id: crypto.randomUUID(), lead_id: null, meta: {} } as unknown as Student)),
            name: String(v.name),
            phone: String(v.phone ?? ""),
            parent: String(v.parent ?? ""),
            subject: String(v.subject),
            level: String(v.level),
            package_sessions: Number(v.package_sessions) || 0,
            package_fee: Number(v.package_fee) || 0,
            opening_balance: Number(v.opening_balance) || 0,
            reg_year: Number(v.reg_year) || null,
            code,
            code_manual: editing?.code_manual ?? false,
            source: String(v.source ?? ""),
            referrer: clean(v.referrer),
          }
          // Như codeSave của app cũ: gõ mã mới thì giữ mã tay; xoá trống thì quay về tự tạo.
          if (code && code !== prev) base.code_manual = true
          else if (!code) base.code_manual = false
          if (!base.code_manual || !base.code) base.code = genCode(base, m.db.students)
          await mut.save("students", base as unknown as Record<string, unknown>, editing ? "Đã lưu học viên" : `Đã thêm ${base.name} · mã ${base.code}`)
        }}
        submitLabel={editing ? "Lưu học viên" : "Thêm học viên"}
      />
      <StatusDialog open={!!statusFor} onOpenChange={(v) => !v && setStatusFor(null)} student={statusFor ? (m.student(statusFor.id) ?? statusFor) : null} />
      <CourseReportDialog open={!!reportFor} onOpenChange={(v) => !v && setReportFor(null)} studentId={reportFor} />
      <EnrollWizard open={enrolling} onOpenChange={setEnrolling} />
    </div>
  )
}
