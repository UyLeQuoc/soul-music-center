/* Thùng rác (quản trị viên): mọi dòng đã xoá, khôi phục hoặc xoá hẳn. */
import { useState } from "react"
import { RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, CardHeader, EmptyState } from "@/components/common"
import { ConfirmDialog } from "@/components/form-dialog"
import { useMutations } from "@/lib/data"
import { vd } from "@/lib/format"
import { TABLE_LABEL, rowLabel } from "@/lib/labels"
import { useM } from "@/lib/model-context"
import type { SoftTable } from "@/lib/types"

const SOURCES: [SoftTable, keyof ReturnType<typeof useM>["db"]][] = [
  ["students", "students"],
  ["classes", "classes"],
  ["invoices", "invoices"],
  ["leads", "leads"],
  ["teachers", "teachers"],
  ["staff", "staff"],
  ["extra_shifts", "extraShifts"],
  ["staff_shifts", "staffShifts"],
  ["posts", "posts"],
  ["expenses", "expenses"],
]

export default function TrashPage() {
  const m = useM()
  const mut = useMutations()
  const [purge, setPurge] = useState<{ table: SoftTable; id: string; label: string } | null>(null)
  const who = (id?: string | null) => {
    const p = m.db.profiles.find((x) => x.id === id)
    return p ? p.full_name || p.email : "—"
  }
  const items = SOURCES.flatMap(([table, key]) =>
    (m.db[key] as unknown as Record<string, unknown>[])
      .filter((r) => r.deleted_at)
      .map((r) => ({ table, id: String(r.id), label: rowLabel(m, table, r), at: String(r.deleted_at), by: r.deleted_by as string | null })),
  ).sort((a, b) => b.at.localeCompare(a.at))

  return (
    <Card>
      <CardHeader title="Thùng rác" description="Những gì đã xoá nằm ở đây cho tới khi quản trị viên xoá hẳn. Khôi phục là dòng trở lại đúng chỗ cũ." />
      {items.length ? (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {items.map((x) => (
            <li key={`${x.table}-${x.id}`} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex min-w-0 items-center gap-2">
                  <Badge>{TABLE_LABEL[x.table]}</Badge>
                  <span className="truncate text-sm font-medium">{x.label || "—"}</span>
                </p>
                <p className="mt-1 text-xs text-muted">
                  Xoá ngày {vd(x.at.slice(0, 10))} lúc {x.at.slice(11, 16)} · bởi {who(x.by)}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" onClick={() => void mut.restore(x.table, x.id)}>
                  <RotateCcw /> Khôi phục
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setPurge(x)}>
                  <Trash2 /> Xoá hẳn
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Trash2} title="Thùng rác trống" description="Khi ai đó xoá học viên, buổi học, phiếu học phí… mục đó sẽ nằm ở đây." />
      )}
      {purge ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setPurge(null)}
          danger
          title={`Xoá hẳn "${purge.label}"?`}
          description={
            purge.table === "students"
              ? "Xoá hẳn học viên là xoá luôn điểm danh và phiếu học phí của học viên đó. Không khôi phục được."
              : "Mục này bị xoá khỏi database và không khôi phục được. Lịch sử thay đổi vẫn giữ bản ghi lần xoá."
          }
          confirmLabel="Xoá hẳn"
          onConfirm={() => mut.purge(purge.table, purge.id)}
        />
      ) : null}
    </Card>
  )
}
