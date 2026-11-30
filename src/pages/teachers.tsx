/* Giáo viên (vTea / editTea): đơn giá lương theo giờ, 1 kèm 1 và lớp nhóm. */
import { useEffect, useState } from "react"
import { useSearchParams } from "react-router"
import { GraduationCap, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, EmptyState, SearchInput, Table, Td, Th, Toolbar } from "@/components/common"
import { FormDialog, type Values } from "@/components/form-dialog"
import { RowActions } from "@/components/schedule/shared"
import { useMutations } from "@/lib/data"
import { byName, matches, money, phoneFmt } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Teacher } from "@/lib/types"

const FIELDS = [
  { key: "name", label: "Họ tên", required: true, placeholder: "VD: T. Hoan" },
  { key: "phone", label: "SĐT", type: "tel" as const },
  { key: "rate_1on1", label: "Lương/giờ dạy 1 kèm 1", type: "money" as const, half: true },
  { key: "rate_group", label: "Lương/giờ dạy lớp nhóm", type: "money" as const, half: true },
]

export default function TeachersPage() {
  const m = useM()
  const mut = useMutations()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState("")
  const [editing, setEditing] = useState<Teacher | null | undefined>(undefined)

  /* Link từ Tìm nhanh: ?q= điền sẵn ô tìm rồi gỡ khỏi URL. */
  const qParam = params.get("q")
  useEffect(() => {
    if (qParam === null) return
    setQ(qParam)
    setParams(
      (p) => {
        p.delete("q")
        return p
      },
      { replace: true },
    )
  }, [qParam, setParams])

  const classCount = new Map<string, number>()
  for (const c of m.classes) if (c.teacher_id) classCount.set(c.teacher_id, (classCount.get(c.teacher_id) ?? 0) + 1)
  const list = m.teachers.filter((t) => matches(q, t.name, t.phone)).sort(byName)

  const save = async (v: Values) => {
    await mut.save(
      "teachers",
      {
        ...((editing ?? {}) as Record<string, unknown>),
        name: String(v.name),
        phone: String(v.phone ?? ""),
        rate_1on1: Number(v.rate_1on1) || 0,
        rate_group: Number(v.rate_group) || 0,
        meta: editing?.meta ?? {},
      },
      editing ? "Đã lưu giáo viên" : "Đã thêm giáo viên",
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Tìm giáo viên, SĐT…" className="sm:w-72" />
        <Button variant="default" className="sm:ml-auto" onClick={() => setEditing(null)}>
          <Plus /> Thêm giáo viên
        </Button>
      </Toolbar>

      <Card className="overflow-hidden">
        {list.length ? (
          <>
            <div className="hidden sm:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Họ tên</Th>
                    <Th>SĐT</Th>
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
                      <Td className="font-medium">{t.name}</Td>
                      <Td className="whitespace-nowrap tabular-nums">{t.phone ? phoneFmt(t.phone) : <span className="text-muted">—</span>}</Td>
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
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.name}</p>
                    <p className="truncate text-xs text-muted tabular-nums">
                      {t.phone ? phoneFmt(t.phone) : "Chưa có SĐT"} · {classCount.get(t.id) ?? 0} lớp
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
          <EmptyState icon={GraduationCap} title={`Không có giáo viên nào khớp "${q}"`} action={<Button onClick={() => setQ("")}>Xoá tìm kiếm</Button>} />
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
        fields={FIELDS}
        initial={editing ? { name: editing.name, phone: editing.phone, rate_1on1: editing.rate_1on1, rate_group: editing.rate_group } : { name: "", phone: "", rate_1on1: 120000, rate_group: 150000 }}
        onSubmit={save}
        submitLabel={editing ? "Lưu giáo viên" : "Thêm giáo viên"}
      />
    </div>
  )
}
