/* Học viên — tra cứu gói học và số buổi còn lại; thêm, sửa, tạo phiếu báo.
   Buổi còn lại = số buổi từ sổ cũ − buổi đã học (Có mặt, Không phép, Học bù) + buổi của các phiếu đã thu. */
import { useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { MoreHorizontal, Pencil, Plus, Receipt, Trash2, Users } from "lucide-react"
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
import { LEVELS, SUBJECTS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { genCode } from "@/lib/domain"
import { byName, clean, matches, money, phoneFmt } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Student } from "@/lib/types"
import { cn } from "@/lib/utils"

function RowActions({ s, onEdit }: { s: Student; onEdit: () => void }) {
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
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Sửa học viên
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

function Remaining({ n }: { n: number }) {
  return <span className={cn("font-semibold tabular-nums", n <= 1 && "text-[var(--error-strong)]")}>{n}</span>
}

export default function StudentsPage() {
  const m = useM()
  const mut = useMutations()
  const [q, setQ] = useState("")
  const [subject, setSubject] = useState("")
  const [editing, setEditing] = useState<Student | null>(null)
  const [open, setOpen] = useState(false)

  const list = useMemo(
    () =>
      m.students
        .filter((s) => (!subject || s.subject === subject) && matches(q, s.name, s.code, s.phone, s.parent, s.subject))
        .sort(byName),
    [m.students, q, subject],
  )
  const subjects = useMemo(() => SUBJECTS.filter((x) => m.students.some((s) => s.subject === x)), [m.students])

  const openForm = (s: Student | null) => {
    setEditing(s)
    setOpen(true)
  }

  const initial = editing
    ? { ...editing, reg_year: editing.reg_year ?? "" }
    : { name: "", phone: "", parent: "", subject: "Piano nhóm", reg_year: new Date().getFullYear(), level: "Basics", package_sessions: 8, package_fee: 0, opening_balance: 0, code: "" }

  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Tìm học viên…" className="sm:w-72" />
        <Select value={subject || "__all"} onValueChange={(v) => setSubject(v === "__all" ? "" : v)}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Lọc theo môn">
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
        <Button variant="default" className="sm:ml-auto" onClick={() => openForm(null)}>
          <Plus /> Thêm học viên
        </Button>
      </Toolbar>

      <Card className="@container overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm text-muted sm:px-5">
          <span>
            <span className="font-medium text-foreground tabular-nums">{list.length}</span> học viên
            {list.length !== m.students.length ? ` trong ${m.students.length}` : ""}
          </span>
          <span className="ml-auto tabular-nums">
            Sắp hết buổi: <span className="font-medium text-[var(--error-strong)]">{list.filter((s) => (m.remaining.get(s.id) ?? 0) <= 1).length}</span>
          </span>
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
                    setSubject("")
                  }}
                >
                  Xoá tìm kiếm
                </Button>
              ) : (
                <Button variant="default" onClick={() => openForm(null)}>
                  <Plus /> Thêm học viên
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
                  <Th className="hidden @4xl:table-cell">Trình độ</Th>
                  <Th className="hidden @3xl:table-cell" align="right">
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
                  <Tr key={s.id} className="cursor-pointer" onClick={() => openForm(s)}>
                    <Td className="w-full max-w-0 min-w-48">
                      <p className="truncate" title={[s.name, phoneFmt(s.phone), s.parent ? `PH: ${s.parent}` : ""].filter(Boolean).join(" · ")}>
                        <span className="font-medium">{s.name}</span>
                        {s.phone || s.parent ? (
                          <span className="text-xs text-muted">
                            {" · "}
                            {[phoneFmt(s.phone), s.parent ? `PH: ${s.parent}` : ""].filter(Boolean).join(" · ")}
                          </span>
                        ) : null}
                      </p>
                    </Td>
                    <Td className="font-medium whitespace-nowrap tabular-nums">{s.code || <Empty />}</Td>
                    <Td className="whitespace-nowrap">
                      <Subject name={s.subject} />
                    </Td>
                    <Td className="hidden whitespace-nowrap @4xl:table-cell">{s.level || <Empty />}</Td>
                    <Td align="right" className="hidden whitespace-nowrap @3xl:table-cell">
                      {s.package_sessions} buổi · {money(s.package_fee)}
                    </Td>
                    <Td align="right">
                      <Remaining n={m.remaining.get(s.id) ?? 0} />
                    </Td>
                    <Td className="w-12 text-right" onClick={(e) => e.stopPropagation()}>
                      <RowActions s={s} onEdit={() => openForm(s)} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>

            {/* Dưới sm: danh sách dòng */}
            <ul className="divide-y divide-border sm:hidden">
              {list.map((s) => (
                <li key={s.id} className="flex items-start gap-3 px-4 py-3">
                  <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => openForm(s)}>
                    <p className="truncate text-sm font-medium">{s.name}</p>
                    <p className="truncate text-xs text-muted">
                      {[s.code, s.parent ? `PH: ${s.parent}` : ""].filter(Boolean).join(" · ") || "—"}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      <Subject name={s.subject} className="min-w-0 text-muted" />
                      <span className="ml-auto shrink-0 text-muted">
                        còn <Remaining n={m.remaining.get(s.id) ?? 0} /> buổi
                      </span>
                    </div>
                  </button>
                  <RowActions s={s} onEdit={() => openForm(s)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Sửa học viên" : "Thêm học viên"}
        initial={initial}
        fields={[
          { key: "name", label: "Họ tên", required: true },
          { key: "phone", label: "Số điện thoại", type: "tel", half: true },
          { key: "parent", label: "Phụ huynh", half: true, hint: "Anh chị em cùng phụ huynh thì ghi giống nhau để gộp phiếu" },
          { key: "subject", label: "Môn học", type: "select", half: true, options: SUBJECTS.map((x) => ({ value: x, label: x })) },
          { key: "level", label: "Trình độ", type: "select", half: true, options: LEVELS.map((x) => ({ value: x, label: x })) },
          { key: "package_sessions", label: "Số buổi mỗi gói", type: "number", half: true },
          { key: "package_fee", label: "Học phí mỗi gói", type: "money", half: true },
          { key: "reg_year", label: "Năm đăng ký học", type: "number", half: true },
          {
            key: "opening_balance",
            label: "Số buổi tồn từ sổ cũ",
            type: "number",
            half: true,
            hint: "App tự trừ theo điểm danh và cộng khi thu học phí",
          },
          { key: "code", label: "Mã học viên", hint: "Để trống thì tự tạo: chữ cái đầu tên - môn - năm" },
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
          }
          // Như codeSave của app cũ: gõ mã mới thì giữ mã tay; xoá trống thì quay về tự tạo.
          if (code && code !== prev) base.code_manual = true
          else if (!code) base.code_manual = false
          if (!base.code_manual || !base.code) base.code = genCode(base, m.db.students)
          await mut.save("students", base as unknown as Record<string, unknown>, editing ? "Đã lưu học viên" : `Đã thêm ${base.name} · mã ${base.code}`)
        }}
        submitLabel={editing ? "Lưu học viên" : "Thêm học viên"}
      />
    </div>
  )
}
