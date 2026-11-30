/* Nhân viên (vStaff): chấm ca theo ngày, bảng giờ theo tháng, danh sách nhân viên. */
import { useState } from "react"
import { useSearchParams } from "react-router"
import { CalendarClock, IdCard, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, DateNav, EmptyState, MonthNav, Table, Td, Th, Toolbar, dayTitle } from "@/components/common"
import { FormDialog, type Values } from "@/components/form-dialog"
import { RowActions, Segmented, shiftHours } from "@/components/schedule/shared"
import { SHIFTS, STAFF_ROLES } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { live } from "@/lib/domain"
import { byName, daysInMonth, hoursFmt, phoneFmt, thisMonth, today } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Staff, StaffShift } from "@/lib/types"
import { cn } from "@/lib/utils"

type View = "ngay" | "thang" | "ds"
const roleRank = (r: string) => STAFF_ROLES.indexOf(r) // Quản lý trước Lễ tân
const sortStaff = (a: Staff, b: Staff) => roleRank(a.role) - roleRank(b.role) || a.name.localeCompare(b.name, "vi")

/* ---------- Theo ngày ---------- */
function DayView() {
  const m = useM()
  const mut = useMutations()
  const [params, setParams] = useSearchParams()
  const date = params.get("ngay") ?? today()
  const setDate = (d: string) => setParams((p) => (p.set("ngay", d), p), { replace: true })
  const [editing, setEditing] = useState<{ row: StaffShift | null; shift: string } | null>(null)
  const staff = live(m.db.staff)
  const list = live(m.db.staffShifts)
    .filter((x) => x.shift_date === date)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
  const total = list.reduce((a, x) => a + shiftHours(x.start_time, x.end_time), 0)

  const open = (shift: string) => setEditing({ row: null, shift })
  const initial = (): Values => {
    const r = editing?.row
    if (r) return { staff_id: r.staff_id, shift_date: r.shift_date, shift: r.shift, start_time: r.start_time, end_time: r.end_time, note: r.note }
    const s = editing?.shift ?? "Sáng"
    return { staff_id: "", shift_date: date, shift: s, start_time: SHIFTS[s][0], end_time: SHIFTS[s][1], note: "" }
  }
  const save = async (v: Values) => {
    const r = editing?.row
    await mut.save(
      "staff_shifts",
      {
        ...((r ?? {}) as Record<string, unknown>),
        staff_id: String(v.staff_id),
        shift_date: String(v.shift_date),
        shift: String(v.shift),
        start_time: String(v.start_time),
        end_time: String(v.end_time),
        note: String(v.note ?? ""),
        meta: r?.meta ?? {},
      },
      r ? "Đã lưu ca làm" : "Đã thêm ca làm",
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <DateNav value={date} onChange={setDate} label={dayTitle(date)} />
        <div className="grid grid-cols-3 gap-2 lg:ml-auto lg:flex">
          {Object.keys(SHIFTS).map((s) => (
            <Button key={s} onClick={() => open(s)} className="px-3">
              <Plus /> Ca {s.toLowerCase()}
            </Button>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        {list.length ? (
          <>
            <div className="hidden sm:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Nhân viên</Th>
                    <Th>Chức vụ</Th>
                    <Th>Ca</Th>
                    <Th>Giờ làm</Th>
                    <Th align="right">Số giờ</Th>
                    <Th>Ghi chú</Th>
                    <Th className="w-12">
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((x) => {
                    const s = m.db.staff.find((y) => y.id === x.staff_id)
                    return (
                      <tr key={x.id} className="[&:last-child>td]:border-b-0">
                        <Td className="font-medium">{s?.name ?? <span className="text-muted">(đã xoá)</span>}</Td>
                        <Td>{s ? <Badge>{s.role}</Badge> : <span className="text-muted">—</span>}</Td>
                        <Td>{x.shift}</Td>
                        <Td className="whitespace-nowrap tabular-nums">
                          {x.start_time}–{x.end_time}
                        </Td>
                        <Td align="right">{hoursFmt(shiftHours(x.start_time, x.end_time))}</Td>
                        <Td className="max-w-64 truncate text-muted">{x.note || "—"}</Td>
                        <Td align="right">
                          <RowActions label={`ca ${x.shift}`} onEdit={() => setEditing({ row: x, shift: x.shift })} onDelete={() => void mut.trash("staff_shifts", x.id, "ca làm")} />
                        </Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </div>
            <ul className="divide-y divide-border sm:hidden">
              {list.map((x) => {
                const s = m.db.staff.find((y) => y.id === x.staff_id)
                return (
                  <li key={x.id} className="flex items-start gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s?.name ?? "(đã xoá)"}</p>
                      <p className="truncate text-xs text-muted tabular-nums">
                        {s?.role} · Ca {x.shift.toLowerCase()} {x.start_time}–{x.end_time} · {hoursFmt(shiftHours(x.start_time, x.end_time))} giờ
                      </p>
                      {x.note ? <p className="mt-0.5 truncate text-xs text-muted">{x.note}</p> : null}
                    </div>
                    <RowActions label={`ca ${x.shift}`} onEdit={() => setEditing({ row: x, shift: x.shift })} onDelete={() => void mut.trash("staff_shifts", x.id, "ca làm")} />
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <EmptyState icon={CalendarClock} title="Chưa có ca làm nào trong ngày" description="Thêm ca sáng, chiều hoặc tối. Một người có thể làm nhiều ca, nhiều người có thể trùng giờ." />
        )}
      </Card>
      {list.length ? (
        <p className="text-sm text-muted">
          Tổng giờ trong ngày: <span className="font-medium text-foreground tabular-nums">{hoursFmt(total)}</span>
        </p>
      ) : null}

      <FormDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing?.row ? "Sửa ca làm" : `Thêm ca ${editing?.shift.toLowerCase() ?? ""}`}
        fields={[
          {
            key: "staff_id",
            label: "Nhân viên",
            type: "select",
            required: true,
            options: staff.slice().sort(sortStaff).map((s) => ({ value: s.id, label: `${s.name} (${s.role})` })),
          },
          { key: "shift_date", label: "Ngày", type: "date", required: true },
          { key: "shift", label: "Ca", type: "select", options: Object.keys(SHIFTS).map((s) => ({ value: s, label: s })) },
          { key: "start_time", label: "Giờ vào", type: "time", required: true, half: true },
          { key: "end_time", label: "Giờ ra", type: "time", required: true, half: true },
          { key: "note", label: "Ghi chú" },
        ]}
        initial={initial()}
        onSubmit={save}
        submitLabel={editing?.row ? "Lưu ca làm" : "Thêm ca làm"}
      />
    </div>
  )
}

/* ---------- Theo tháng ---------- */
function MonthView() {
  const m = useM()
  const [params, setParams] = useSearchParams()
  const ym = params.get("thang") ?? thisMonth()
  const setYm = (v: string) => setParams((p) => (p.set("thang", v), p), { replace: true })
  const dn = daysInMonth(ym)
  const cells = new Map<string, Map<number, { h: number; t: string[] }>>()
  for (const x of live(m.db.staffShifts)) {
    if (!x.shift_date.startsWith(ym)) continue
    const row = cells.get(x.staff_id) ?? new Map()
    const d = Number(x.shift_date.slice(8))
    const c = row.get(d) ?? { h: 0, t: [] }
    c.h += shiftHours(x.start_time, x.end_time)
    c.t.push(`${x.shift} ${x.start_time}-${x.end_time}`)
    row.set(d, c)
    cells.set(x.staff_id, row)
  }
  const staff = live(m.db.staff).slice().sort(sortStaff)
  const byRole = new Map<string, number>()
  const rows = staff.map((s) => {
    const row = cells.get(s.id)
    const total = row ? [...row.values()].reduce((a, c) => a + c.h, 0) : 0
    byRole.set(s.role, (byRole.get(s.role) ?? 0) + total)
    return { s, row, total }
  })
  const days = Array.from({ length: dn }, (_, i) => i + 1)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <MonthNav value={ym} onChange={setYm} />
        <p className="text-sm text-muted sm:ml-auto">
          {STAFF_ROLES.map((r, i) => (
            <span key={r}>
              {i ? " · " : ""}
              {r}: <span className="font-medium text-foreground tabular-nums">{hoursFmt(byRole.get(r) ?? 0)} giờ</span>
            </span>
          ))}
        </p>
      </div>
      <Card className="overflow-hidden">
        {staff.length ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 h-10 w-32 min-w-32 border-b border-border bg-surface px-4 text-left font-medium text-muted sm:w-44 sm:min-w-44">Nhân viên</th>
                  <th className="h-10 border-b border-border px-3 text-right font-medium whitespace-nowrap text-muted">Tổng giờ</th>
                  {days.map((d) => (
                    <th key={d} className="h-10 min-w-8 border-b border-border px-1 text-center font-medium text-muted tabular-nums">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ s, row, total }) => (
                  <tr key={s.id} className="[&:last-child>td]:border-b-0">
                    <td className="sticky left-0 z-10 border-b border-border bg-surface px-4 py-2">
                      <span className="block max-w-24 truncate text-sm font-medium sm:max-w-36" title={s.name}>{s.name}</span>
                      <span className="text-xs text-muted">{s.role}</span>
                    </td>
                    <td className="border-b border-border px-3 py-2 text-right text-sm font-semibold tabular-nums">{hoursFmt(total)}</td>
                    {days.map((d) => {
                      const c = row?.get(d)
                      return (
                        <td
                          key={d}
                          title={c ? c.t.join(", ") : undefined}
                          className={cn("border-b border-border px-1 py-2 text-center tabular-nums", c && "bg-[var(--success-bg)] font-medium text-[var(--success)]")}
                        >
                          {c ? hoursFmt(c.h) : ""}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={IdCard} title="Chưa có nhân viên" description="Thêm nhân viên ở tab Danh sách nhân viên." />
        )}
      </Card>
      <p className="text-sm text-muted">Rê chuột vào ô để xem các ca trong ngày.</p>
    </div>
  )
}

/* ---------- Danh sách ---------- */
function ListView() {
  const m = useM()
  const mut = useMutations()
  const [editing, setEditing] = useState<Staff | null | undefined>(undefined)
  const list = live(m.db.staff).slice().sort(byName)
  const roles = STAFF_ROLES.map((r) => ({ value: r, label: r }))
  if (editing?.role && !STAFF_ROLES.includes(editing.role)) roles.push({ value: editing.role, label: editing.role })

  const save = async (v: Values) => {
    await mut.save(
      "staff",
      { ...((editing ?? {}) as Record<string, unknown>), name: String(v.name), phone: String(v.phone ?? ""), role: String(v.role), meta: editing?.meta ?? {} },
      editing ? "Đã lưu nhân viên" : "Đã thêm nhân viên",
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <p className="text-sm text-muted">
          <span className="font-medium text-foreground tabular-nums">{list.length}</span> nhân viên. Tên ở đây hiện trong ô Người lập phiếu, Người tư vấn.
        </p>
        <Button variant="default" className="sm:ml-auto" onClick={() => setEditing(null)}>
          <Plus /> Thêm nhân viên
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
                    <Th>Chức vụ</Th>
                    <Th className="w-12">
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.id} className="[&:last-child>td]:border-b-0">
                      <Td className="font-medium">{s.name}</Td>
                      <Td className="whitespace-nowrap tabular-nums">{s.phone ? phoneFmt(s.phone) : <span className="text-muted">—</span>}</Td>
                      <Td>
                        <Badge tone={s.role === "Quản lý" ? "primary" : "neutral"}>{s.role}</Badge>
                      </Td>
                      <Td align="right">
                        <RowActions label={s.name} onEdit={() => setEditing(s)} onDelete={() => void mut.trash("staff", s.id, "nhân viên")} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <ul className="divide-y divide-border sm:hidden">
              {list.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.name}</p>
                    <p className="truncate text-xs text-muted tabular-nums">{s.phone ? phoneFmt(s.phone) : "Chưa có SĐT"}</p>
                  </div>
                  <Badge tone={s.role === "Quản lý" ? "primary" : "neutral"}>{s.role}</Badge>
                  <RowActions label={s.name} onEdit={() => setEditing(s)} onDelete={() => void mut.trash("staff", s.id, "nhân viên")} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <EmptyState
            icon={IdCard}
            title="Chưa có nhân viên"
            action={
              <Button variant="default" onClick={() => setEditing(null)}>
                <Plus /> Thêm nhân viên
              </Button>
            }
          />
        )}
      </Card>
      <FormDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        title={editing ? "Sửa nhân viên" : "Thêm nhân viên"}
        fields={[
          { key: "name", label: "Họ tên", required: true },
          { key: "phone", label: "SĐT", type: "tel", half: true },
          { key: "role", label: "Chức vụ", type: "select", half: true, options: roles },
        ]}
        initial={editing ? { name: editing.name, phone: editing.phone, role: editing.role } : { name: "", phone: "", role: "Lễ tân" }}
        onSubmit={save}
        submitLabel={editing ? "Lưu nhân viên" : "Thêm nhân viên"}
      />
    </div>
  )
}

export default function StaffPage() {
  const [params, setParams] = useSearchParams()
  const view = (params.get("xem") as View) || "ngay"
  const setView = (v: View) => setParams((p) => (p.set("xem", v), p), { replace: true })
  return (
    <div className="flex flex-col gap-4">
      <Segmented<View>
        label="Chế độ xem"
        value={view}
        onChange={setView}
        options={[
          { value: "ngay", label: "Theo ngày" },
          { value: "thang", label: "Theo tháng" },
          { value: "ds", label: <><span className="sm:hidden">Danh sách</span><span className="hidden sm:inline">Danh sách nhân viên</span></> },
        ]}
      />
      {view === "thang" ? <MonthView /> : view === "ds" ? <ListView /> : <DayView />}
    </div>
  )
}
