/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Giao việc + KPI cho nhân viên (đề xuất của Hoan 02/12/2026).
   Việc: một lần hoặc lặp (hằng ngày / trong tuần / trong tháng), giao một người hoặc "ai trong ca".
   KPI: chỉ tiêu tháng (doanh thu, học viên mới, gia hạn, khách tiềm năng, bài đăng) cho một nhân viên hoặc cả trung tâm;
   số đạt tự tính từ phiếu học phí, tiềm năng, bài đăng. Chỉ quản trị viên đặt KPI. */
import { useState } from "react"
import { Copy, ListChecks, Plus, Target } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge, Card, CardHeader, EmptyState, MonthNav } from "@/components/common"
import { FilterSelect } from "@/components/filter-bar"
import { FormDialog, MoneyInput, type Values } from "@/components/form-dialog"
import { DataTable } from "@/components/reports/data-table"
import { RowActions } from "@/components/schedule/shared"
import { useAuth } from "@/lib/auth"
import { useMutations } from "@/lib/data"
import { live } from "@/lib/domain"
import { money, num, shiftMonth, thisMonth, today, vd, vMonth } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { KPI_KINDS, REPEATS, TASK_TAGS, isDone, kpiMeta, kpiProgress, periodKey } from "@/lib/staff-ops"
import type { Kpi, KpiKind, Task } from "@/lib/types"
import { cn } from "@/lib/utils"

export const kpiValue = (kind: KpiKind, v: number) => (kpiMeta(kind).money ? money(v) : `${num(v)} ${kpiMeta(kind).unit}`)
/** Tiền gọn trên thẻ: 136 / 200 triệu đ */
export const kpiShort = (kind: KpiKind, v: number) =>
  kpiMeta(kind).money ? (v >= 1_000_000 ? `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(v / 1_000_000)} triệu` : money(v)) : num(v)

export function ProgressBar({ pct, className }: { pct: number; className?: string }) {
  const p = Math.max(0, Math.min(100, pct))
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-secondary", className)} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-[width] duration-500", pct >= 100 ? "bg-[var(--success)]" : "bg-primary")} style={{ width: `${p}%` }} />
    </div>
  )
}

export const repeatLabel = (t: Task) =>
  t.repeat === "day" ? "Hằng ngày" : t.repeat === "week" ? "Mỗi tuần" : t.repeat === "month" ? "Mỗi tháng" : `Ngày ${vd(t.due_date)}`

/* ---------------- Việc cần làm ---------------- */
export function TasksPanel() {
  const m = useM()
  const mut = useMutations()
  const staff = live(m.db.staff).slice().sort((a, b) => a.name.localeCompare(b.name, "vi"))
  const [who, setWho] = useState("")
  const [editing, setEditing] = useState<Task | null | undefined>(undefined)
  const nameOf = (id: string) => (id ? (staff.find((s) => s.id === id)?.name ?? "(đã xoá)") : "Ai trong ca")
  const d = today()
  const list = live(m.db.tasks ?? [])
    .filter((t) => !who || t.staff_id === who || (who === "_" && !t.staff_id))
    .sort((a, b) => Number(isDone(a, d) && !a.repeat) - Number(isDone(b, d) && !b.repeat) || (a.repeat ? 0 : 1) - (b.repeat ? 0 : 1) || (a.due_time || "99").localeCompare(b.due_time || "99"))

  const save = async (v: Values) => {
    await mut.save(
      "tasks",
      {
        ...((editing ?? {}) as Record<string, unknown>),
        title: String(v.title),
        staff_id: String(v.staff_id ?? ""),
        due_date: String(v.due_date || today()),
        due_time: String(v.due_time ?? ""),
        tag: String(v.tag ?? ""),
        repeat: String(v.repeat ?? ""),
        note: String(v.note ?? ""),
        done: editing?.done ?? {},
        meta: editing?.meta ?? {},
      },
      editing ? "Đã lưu việc" : "Đã giao việc",
    )
  }
  const status = (t: Task) => {
    const k = periodKey(t, d)
    const done = t.done?.[k]
    if (t.due_date > d) return <Badge>Từ {vd(t.due_date)}</Badge>
    if (done) return <Badge tone="success">Xong · {done.by}</Badge>
    if (!t.repeat && t.due_date < d) return <Badge tone="danger">Quá hạn</Badge>
    return <Badge tone="warning">{t.repeat === "week" ? "Chưa xong tuần này" : t.repeat === "month" ? "Chưa xong tháng này" : "Chưa xong hôm nay"}</Badge>
  }

  return (
    <Card>
      <CardHeader
        icon={ListChecks}
        title="Việc cần làm"
        description="Việc hiện trên thẻ nhân viên ở Tổng quan, người trong ca tick xong. Việc lặp tự mở lại mỗi ngày / tuần / tháng."
        actions={
          <div className="flex flex-wrap gap-2">
            <FilterSelect
              label="Lọc theo người làm"
              allLabel="Mọi người"
              value={who}
              onChange={setWho}
              className="sm:w-40"
              options={[{ value: "_", label: "Ai trong ca" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
            />
            <Button variant="default" onClick={() => setEditing(null)}>
              <Plus /> Giao việc
            </Button>
          </div>
        }
      />
      <DataTable
        className="mt-3"
        rows={list}
        rowKey={(t) => t.id}
        empty={<EmptyState icon={ListChecks} title="Chưa có việc nào" description="Giao việc như gọi tư vấn, nhắc học phí, đăng bài… cho một người hoặc ai trong ca." />}
        cols={[
          { key: "tm", head: "Giờ", cell: (t) => <span className="tabular-nums">{t.due_time || "—"}</span>, className: "w-16" },
          { key: "t", head: "Việc", cell: (t) => <span className="font-medium">{t.title}</span> },
          { key: "g", head: "Loại", cell: (t) => (t.tag ? <Badge tone="primary">{t.tag}</Badge> : <span className="text-muted">—</span>) },
          { key: "w", head: "Người làm", cell: (t) => nameOf(t.staff_id), className: "whitespace-nowrap" },
          { key: "r", head: "Lặp", cell: (t) => repeatLabel(t), className: "whitespace-nowrap" },
          { key: "s", head: "Hôm nay", cell: status },
          { key: "a", head: <span className="sr-only">Thao tác</span>, cell: (t) => <RowActions label={t.title} onEdit={() => setEditing(t)} onDelete={() => void mut.trash("tasks", t.id, "việc")} />, align: "right", className: "w-12" },
        ]}
        mobile={(t) => (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t.title}</p>
              <p className="text-xs text-muted tabular-nums">
                {[t.due_time, nameOf(t.staff_id), repeatLabel(t), t.tag].filter(Boolean).join(" · ")}
              </p>
              <div className="mt-1">{status(t)}</div>
            </div>
            <RowActions label={t.title} onEdit={() => setEditing(t)} onDelete={() => void mut.trash("tasks", t.id, "việc")} />
          </div>
        )}
      />
      <FormDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        title={editing ? "Sửa việc" : "Giao việc"}
        fields={[
          { key: "title", label: "Việc cần làm", required: true, placeholder: "VD: Gọi tư vấn phụ huynh bé Bảo An" },
          { key: "staff_id", label: "Người làm", type: "select", allowEmpty: "Ai trong ca cũng được", options: staff.map((s) => ({ value: s.id, label: `${s.name} (${s.role})` })), half: true },
          { key: "tag", label: "Loại việc", type: "select", allowEmpty: "—", options: TASK_TAGS.map((x) => ({ value: x, label: x })), half: true },
          { key: "repeat", label: "Lặp lại", type: "select", options: REPEATS.map((r) => ({ value: r.value || "once", label: r.label })), half: true },
          { key: "due_time", label: "Giờ (nếu có)", type: "time", half: true },
          {
            key: "due_date",
            label: "Ngày",
            type: "date",
            required: true,
            hint: "Việc lặp: bắt đầu từ ngày này. Việc một lần quá hạn chưa xong vẫn hiện cho tới khi tick xong.",
          },
          { key: "note", label: "Ghi chú", type: "textarea", advanced: true },
        ]}
        initial={
          editing
            ? { title: editing.title, staff_id: editing.staff_id, tag: editing.tag, repeat: editing.repeat || "once", due_time: editing.due_time, due_date: editing.due_date, note: editing.note }
            : { title: "", staff_id: who && who !== "_" ? who : "", tag: "", repeat: "once", due_time: "", due_date: today(), note: "" }
        }
        onSubmit={(v) => save({ ...v, repeat: v.repeat === "once" ? "" : v.repeat })}
        submitLabel={editing ? "Lưu việc" : "Giao việc"}
      />
    </Card>
  )
}

/* ---------------- KPI ---------------- */
export function KpiPanel() {
  const m = useM()
  const mut = useMutations()
  const { isAdmin } = useAuth()
  const [ym, setYm] = useState(thisMonth())
  const [editing, setEditing] = useState<Kpi | null | undefined>(undefined)
  const staff = live(m.db.staff).slice().sort((a, b) => a.name.localeCompare(b.name, "vi"))
  const nameOf = (id: string) => (id ? (staff.find((s) => s.id === id)?.name ?? "(đã xoá)") : "Cả trung tâm")
  const all = live(m.db.kpis ?? [])
  const rows = all
    .filter((k) => k.month === ym)
    .map((k) => kpiProgress(m, k))
    .sort((a, b) => Number(!a.center) - Number(!b.center) || nameOf(a.kpi.staff_id).localeCompare(nameOf(b.kpi.staff_id), "vi") || KPI_KINDS.findIndex((x) => x.value === a.kpi.kind) - KPI_KINDS.findIndex((x) => x.value === b.kpi.kind))
  const prev = all.filter((k) => k.month === shiftMonth(ym, -1))

  const save = async (v: Values): Promise<string | void> => {
    const kind = String(v.kind) as KpiKind
    const staffId = String(v.staff_id ?? "")
    if (!(Number(v.target) > 0)) return "Nhập chỉ tiêu lớn hơn 0"
    const dup = all.find((k) => k.month === ym && k.kind === kind && k.staff_id === staffId && k.id !== editing?.id)
    if (dup) return `${nameOf(staffId)} đã có KPI ${kpiMeta(kind).label.toLowerCase()} tháng này, sửa dòng đó`
    await mut.save(
      "kpis",
      { ...((editing ?? {}) as Record<string, unknown>), month: ym, kind, staff_id: staffId, target: Number(v.target) || 0, note: String(v.note ?? ""), meta: editing?.meta ?? {} },
      editing ? "Đã lưu KPI" : "Đã đặt KPI",
    )
  }
  const copyPrev = async () => {
    for (const k of prev) if (!all.some((x) => x.month === ym && x.kind === k.kind && x.staff_id === k.staff_id)) await mut.save("kpis", { month: ym, kind: k.kind, staff_id: k.staff_id, target: k.target, note: k.note, meta: {} })
    toast.success(`Đã chép KPI ${vMonth(shiftMonth(ym, -1)).toLowerCase()} sang ${vMonth(ym).toLowerCase()}`)
  }

  return (
    <Card>
      <CardHeader
        icon={Target}
        title={`KPI ${vMonth(ym).toLowerCase()}`}
        description="Số đạt tự tính: doanh thu = học phí đã thu; học viên mới = phiếu đăng ký mới; KPI giao một người thì chỉ tính phiếu / khách do người đó tư vấn, bài do người đó đăng."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthNav value={ym} onChange={setYm} />
            {isAdmin ? (
              <>
                {!rows.length && prev.length ? (
                  <Button onClick={() => void copyPrev()}>
                    <Copy /> Chép tháng trước
                  </Button>
                ) : null}
                <Button variant="default" onClick={() => setEditing(null)}>
                  <Plus /> Đặt KPI
                </Button>
              </>
            ) : null}
          </div>
        }
      />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(r) => r.kpi.id}
        empty={<EmptyState icon={Target} title="Chưa đặt KPI tháng này" description={isAdmin ? "Đặt chỉ tiêu cho cả trung tâm hoặc từng nhân viên; thẻ nhân viên ở Tổng quan hiện tiến độ." : "Quản trị viên đặt KPI, thẻ nhân viên ở Tổng quan hiện tiến độ."} />}
        cols={[
          { key: "w", head: "Giao cho", cell: (r) => <span className="font-medium">{nameOf(r.kpi.staff_id)}</span> },
          { key: "k", head: "KPI", cell: (r) => kpiMeta(r.kpi.kind).label },
          { key: "t", head: "Chỉ tiêu", cell: (r) => kpiValue(r.kpi.kind, Number(r.kpi.target)), align: "right" },
          { key: "a", head: "Đã đạt", cell: (r) => kpiValue(r.kpi.kind, r.actual), align: "right" },
          {
            key: "p",
            head: "Tiến độ",
            cell: (r) => (
              <span className="flex min-w-40 items-center gap-2">
                <ProgressBar pct={r.pct} />
                <span className={cn("w-11 shrink-0 text-right font-medium tabular-nums", r.pct >= 100 && "text-[var(--success)]")}>{r.pct}%</span>
              </span>
            ),
          },
          ...(isAdmin
            ? [{ key: "x", head: <span className="sr-only">Thao tác</span>, cell: (r: (typeof rows)[number]) => <RowActions label={kpiMeta(r.kpi.kind).label} onEdit={() => setEditing(r.kpi)} onDelete={() => void mut.trash("kpis", r.kpi.id, "KPI")} />, align: "right" as const, className: "w-12" }]
            : []),
        ]}
        mobile={(r) => (
          <div className="flex flex-col gap-1.5">
            <p className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium">
                {kpiMeta(r.kpi.kind).label} · {nameOf(r.kpi.staff_id)}
              </span>
              <span className="font-medium tabular-nums">{r.pct}%</span>
            </p>
            <ProgressBar pct={r.pct} />
            <p className="text-xs text-muted tabular-nums">
              {kpiValue(r.kpi.kind, r.actual)} / {kpiValue(r.kpi.kind, Number(r.kpi.target))}
            </p>
          </div>
        )}
      />
      <FormDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        title={editing ? "Sửa KPI" : `Đặt KPI ${vMonth(ym).toLowerCase()}`}
        fields={[
          { key: "staff_id", label: "Giao cho", type: "select", allowEmpty: "Cả trung tâm", options: staff.map((s) => ({ value: s.id, label: `${s.name} (${s.role})` })) },
          { key: "kind", label: "Loại KPI", type: "select", required: true, options: KPI_KINDS.map((k) => ({ value: k.value, label: k.label })), hint: "" },
          {
            key: "target",
            label: "Chỉ tiêu",
            required: true,
            render: ({ v, set, id }) =>
              kpiMeta(String(v.kind) as KpiKind).money ? (
                <MoneyInput id={id} value={Number(v.target) || 0} onChange={(x) => set("target", x)} />
              ) : (
                <input
                  id={id}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={v.target === "" || v.target == null ? "" : String(v.target)}
                  onChange={(e) => set("target", e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm tabular-nums outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-[var(--ring-focus)]"
                />
              ),
          },
          { key: "note", label: "Ghi chú", advanced: true },
        ]}
        initial={editing ? { staff_id: editing.staff_id, kind: editing.kind, target: Number(editing.target), note: editing.note } : { staff_id: "", kind: "revenue", target: 0, note: "" }}
        onSubmit={save}
        submitLabel={editing ? "Lưu KPI" : "Đặt KPI"}
      />
    </Card>
  )
}
