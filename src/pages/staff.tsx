/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Nhân viên (vStaff): chấm ca theo ngày, bảng giờ theo tháng, danh sách nhân viên. */
import { useState } from "react"
import { useSearchParams } from "react-router"
import { CalendarClock, IdCard, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, DateNav, EmptyState, MonthNav, SearchInput, Table, Td, Th, Toolbar, dayTitle } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, NoMatch, ResultCount, countBy, useUrlFilters } from "@/components/filter-bar"
import { cleanPayee, PAYEE_FIELDS } from "@/components/finance/payee"
import { FormDialog, type Values } from "@/components/form-dialog"
import { RowActions, Segmented, shiftHours } from "@/components/schedule/shared"
import { SHIFTS, STAFF_ROLES } from "@/lib/constants"
import { useAuth } from "@/lib/auth"
import { useMutations } from "@/lib/data"
import { live } from "@/lib/domain"
import { byName, daysInMonth, hoursFmt, matches, money, phoneFmt, thisMonth, today } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Staff, StaffShift } from "@/lib/types"
import { cn } from "@/lib/utils"
import { PersonAvatar } from "@/components/person-avatar"
import { ScheduleBoard } from "@/components/staff/schedule-board"
import { KpiPanel, TasksPanel } from "@/components/staff/tasks-kpi"
import { checkText } from "@/components/staff/staff-card"
import { checkOf, isOpenShift } from "@/lib/staff-ops"

type View = "lich" | "ngay" | "thang" | "viec" | "ds"
const roleRank = (r: string) => STAFF_ROLES.indexOf(r) // Quản lý trước Lễ tân
const sortStaff = (a: Staff, b: Staff) => roleRank(a.role) - roleRank(b.role) || a.name.localeCompare(b.name, "vi")

/** Sửa tay một ca đang check in (quên check out): giờ ra nhập tay thành giờ check out. */
const closeMeta = (r: StaffShift | null | undefined, end: string) => {
  const ci = r ? checkOf(r) : null
  if (!r || !ci || ci.out || end === r.start_time) return r?.meta ?? {}
  return { ...r.meta, ci: { ...ci, out: end, by_hand: true } }
}

/* ---------- Theo ngày ---------- */
function DayView() {
  const m = useM()
  const mut = useMutations()
  const [params, setParams] = useSearchParams()
  const date = params.get("ngay") ?? today()
  const setDate = (d: string) => setParams((p) => (p.set("ngay", d), p), { replace: true })
  const [editing, setEditing] = useState<{ row: StaffShift | null; shift: string } | null>(null)
  const staff = live(m.db.staff)
  /* Lọc ca trong ngày theo nhân viên (?nv=) */
  const f = useUrlFilters(["nv"] as const)
  const nv = f.get("nv")
  const dayAll = live(m.db.staffShifts)
    .filter((x) => x.shift_date === date)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
  const list = dayAll.filter((x) => !nv || x.staff_id === nv)
  const byStaff = countBy(dayAll, (x) => x.staff_id)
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
        meta: closeMeta(r, String(v.end_time)),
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

      {dayAll.length ? (
        <FilterBar>
          <FilterSelect
            label="Lọc theo nhân viên"
            allLabel="Mọi nhân viên"
            value={nv}
            onChange={(v) => f.set("nv", v)}
            className="col-span-2 sm:col-auto sm:w-56"
            options={staff
              .slice()
              .sort(byName)
              .map((x) => ({ value: x.id, label: x.name, count: byStaff.get(x.id) ?? 0 }))}
          />
          <ClearFilters show={f.active} onClear={f.clear} />
          <ResultCount show={f.active} count={list.length} unit="ca" className="col-span-2 sm:col-auto" />
        </FilterBar>
      ) : null}

      <Card className="overflow-hidden">
        {dayAll.length && !list.length ? (
          <NoMatch what="ca làm nào" onClear={f.clear} />
        ) : list.length ? (
          <>
            <div className="hidden sm:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Nhân viên</Th>
                    <Th>Chức vụ</Th>
                    <Th>Ca</Th>
                    <Th>Giờ tính lương</Th>
                    <Th align="right">Số giờ</Th>
                    <Th>Check in / out</Th>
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
                        <Td className="font-medium">
                          <span className="flex min-w-0 items-center gap-2.5">
                            {s ? <PersonAvatar name={s.name} seed={s.id} size={28} /> : null}
                            <span className="truncate">{s?.name ?? <span className="text-muted">(đã xoá)</span>}</span>
                          </span>
                        </Td>
                        <Td>{s ? <Badge>{s.role}</Badge> : <span className="text-muted">—</span>}</Td>
                        <Td>{x.shift}</Td>
                        <Td className="whitespace-nowrap tabular-nums">
                          {x.start_time}–{x.end_time}
                        </Td>
                        <Td align="right">{hoursFmt(shiftHours(x.start_time, x.end_time))}</Td>
                        <Td className="text-xs">
                          {checkOf(x) ? (
                            <span className={cn("tabular-nums", isOpenShift(x) ? "text-[var(--success)]" : "text-muted")}>{isOpenShift(x) ? `Đang làm · ${checkText(x)}` : checkText(x)}</span>
                          ) : (
                            <span className="text-muted">Nhập tay</span>
                          )}
                        </Td>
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
                    {s ? <PersonAvatar name={s.name} seed={s.id} size={40} className="mt-0.5" /> : null}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s?.name ?? "(đã xoá)"}</p>
                      <p className="truncate text-xs text-muted tabular-nums">
                        {s?.role} · Ca {x.shift.toLowerCase()} {x.start_time}–{x.end_time} · {hoursFmt(shiftHours(x.start_time, x.end_time))} giờ
                      </p>
                      {checkOf(x) ? <p className="mt-0.5 truncate text-xs text-muted tabular-nums">{checkText(x)}</p> : null}
                      {x.note ? <p className="mt-0.5 truncate text-xs text-muted">{x.note}</p> : null}
                    </div>
                    <RowActions label={`ca ${x.shift}`} onEdit={() => setEditing({ row: x, shift: x.shift })} onDelete={() => void mut.trash("staff_shifts", x.id, "ca làm")} />
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <EmptyState icon={CalendarClock} title="Chưa có ca làm nào trong ngày" description="Nhân viên bấm Check in / Check out ở thẻ nhân viên (Tổng quan), giờ tự hiện ở đây. Quên chấm thì thêm ca sáng, chiều, tối bằng tay." />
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
                      <span className="flex items-center gap-2">
                        <PersonAvatar name={s.name} seed={s.id} size={24} className="hidden sm:block" />
                        <span className="min-w-0">
                          <span className="block max-w-24 truncate text-sm font-medium sm:max-w-32" title={s.name}>{s.name}</span>
                          <span className="text-xs text-muted">{s.role}</span>
                        </span>
                      </span>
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
  const { isAdmin } = useAuth()
  /* Lọc danh sách: ?nvq= (tên, SĐT) &cv= (chức vụ) */
  const f = useUrlFilters(["nvq", "cv"] as const)
  const q = f.get("nvq")
  const cv = f.get("cv")
  const allStaff = live(m.db.staff).slice().sort(byName)
  const roleCounts = countBy(allStaff, (x) => x.role)
  const list = allStaff.filter((x) => (!cv || x.role === cv) && matches(q, x.name, x.phone))
  const rateOf = (id?: string) => (id ? m.db.staffRates.find((x) => x.staff_id === id) : undefined)
  const accOf = (id?: string) => (id ? m.db.payeeAccounts.find((x) => x.person_type === "staff" && x.person_id === id) : undefined)
  const roles = STAFF_ROLES.map((r) => ({ value: r, label: r }))
  if (editing?.role && !STAFF_ROLES.includes(editing.role)) roles.push({ value: editing.role, label: editing.role })

  const save = async (v: Values) => {
    const saved = await mut.save(
      "staff",
      { ...((editing ?? {}) as Record<string, unknown>), name: String(v.name), phone: String(v.phone ?? ""), role: String(v.role), meta: editing?.meta ?? {} },
      editing ? "Đã lưu nhân viên" : "Đã thêm nhân viên",
    )
    if (!isAdmin) return
    const id = String((saved as { id?: string }).id)
    const old = rateOf(editing?.id)
    const r = {
      hourly_rate: Number(v.hourly_rate) || 0,
      commission_new_pct: Math.min(100, Math.max(0, Number(v.commission_new_pct) || 0)),
      commission_renew_pct: Math.min(100, Math.max(0, Number(v.commission_renew_pct) || 0)),
    }
    if (r.hourly_rate !== (Number(old?.hourly_rate) || 0) || r.commission_new_pct !== (Number(old?.commission_new_pct) || 0) || r.commission_renew_pct !== (Number(old?.commission_renew_pct) || 0))
      await mut.setStaffRate(id, r, "")
    const acc = cleanPayee(v)
    const oldAcc = accOf(editing?.id)
    const changed = acc.bank_code !== (oldAcc?.bank_code ?? "") || acc.account_no !== (oldAcc?.account_no ?? "") || acc.holder !== (oldAcc?.holder ?? "")
    if (changed && (acc.account_no || oldAcc)) await mut.setPayee("staff", id, acc)
  }

  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <FilterBar className="sm:flex-1">
          <SearchInput value={q} onChange={(v) => f.set("nvq", v)} placeholder="Tìm tên, SĐT…" className="col-span-2 sm:w-64 sm:shrink-0" />
          <FilterSelect
            label="Lọc theo chức vụ"
            allLabel="Mọi chức vụ"
            value={cv}
            onChange={(v) => f.set("cv", v)}
            className="col-span-2 sm:col-auto"
            options={[...roleCounts.keys()].sort().map((x) => ({ value: x, label: x, count: roleCounts.get(x) }))}
          />
          <ClearFilters show={f.active} onClear={f.clear} />
        </FilterBar>
        <Button variant="default" className="sm:ml-auto" onClick={() => setEditing(null)}>
          <Plus /> Thêm nhân viên
        </Button>
      </Toolbar>
      <ResultCount
        show={f.active}
        count={list.length}
        unit="nhân viên"
        idle={
          <>
            <span className="font-medium text-foreground tabular-nums">{allStaff.length}</span> nhân viên. Tên ở đây hiện trong ô Người lập phiếu, Người tư vấn.
          </>
        }
      />
      <Card className="overflow-hidden">
        {allStaff.length && !list.length ? (
          <NoMatch what="nhân viên nào" onClear={f.clear} />
        ) : list.length ? (
          <>
            <div className="hidden sm:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Họ tên</Th>
                    <Th>SĐT</Th>
                    <Th>Chức vụ</Th>
                    {isAdmin ? (
                      <>
                        <Th align="right">Lương/giờ</Th>
                        <Th align="right">HH mới</Th>
                        <Th align="right">HH gia hạn</Th>
                      </>
                    ) : null}
                    <Th className="w-12">
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.id} className="[&:last-child>td]:border-b-0">
                      <Td className="font-medium">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <PersonAvatar name={s.name} seed={s.id} size={32} />
                          <span className="truncate">{s.name}</span>
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap tabular-nums">{s.phone ? phoneFmt(s.phone) : <span className="text-muted">—</span>}</Td>
                      <Td>
                        <Badge tone={s.role === "Quản lý" ? "primary" : "neutral"}>{s.role}</Badge>
                      </Td>
                      {isAdmin ? (
                        <>
                          <Td align="right">{rateOf(s.id)?.hourly_rate ? money(Number(rateOf(s.id)?.hourly_rate)) : <span className="text-[var(--warning)]">Chưa đặt</span>}</Td>
                          <Td align="right">{Number(rateOf(s.id)?.commission_new_pct) || 0}%</Td>
                          <Td align="right">{Number(rateOf(s.id)?.commission_renew_pct) || 0}%</Td>
                        </>
                      ) : null}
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
                  <PersonAvatar name={s.name} seed={s.id} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.name}</p>
                    <p className="truncate text-xs text-muted tabular-nums">{s.phone ? phoneFmt(s.phone) : "Chưa có SĐT"}</p>
                    {isAdmin ? (
                      <p className="truncate text-xs text-muted tabular-nums">
                        {rateOf(s.id)?.hourly_rate ? `${money(Number(rateOf(s.id)?.hourly_rate))}/giờ` : "Chưa đặt lương/giờ"} · HH {Number(rateOf(s.id)?.commission_new_pct) || 0}% / {Number(rateOf(s.id)?.commission_renew_pct) || 0}%
                      </p>
                    ) : null}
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
          ...(isAdmin
            ? [
                { key: "hourly_rate", label: "Lương/giờ (tính lương ở mục Tài chính)", type: "money" as const },
                { key: "commission_new_pct", label: "Hoa hồng phiếu đăng ký mới (%)", type: "number" as const, half: true, hint: "% học phí đã thu của phiếu do người này tư vấn", advanced: true },
                { key: "commission_renew_pct", label: "Hoa hồng phiếu gia hạn (%)", type: "number" as const, half: true, advanced: true },
                ...PAYEE_FIELDS.map((f) => ({ ...f, advanced: true })),
              ]
            : []),
        ]}
        initial={{
          ...(editing ? { name: editing.name, phone: editing.phone, role: editing.role } : { name: "", phone: "", role: "Lễ tân" }),
          hourly_rate: Number(rateOf(editing?.id)?.hourly_rate) || 0,
          commission_new_pct: Number(rateOf(editing?.id)?.commission_new_pct) || 0,
          commission_renew_pct: Number(rateOf(editing?.id)?.commission_renew_pct) || 0,
          bank_code: accOf(editing?.id)?.bank_code ?? "",
          account_no: accOf(editing?.id)?.account_no ?? "",
          holder: accOf(editing?.id)?.holder ?? "",
        }}
        onSubmit={save}
        submitLabel={editing ? "Lưu nhân viên" : "Thêm nhân viên"}
      />
    </div>
  )
}

export default function StaffPage() {
  const [params, setParams] = useSearchParams()
  const view = (params.get("xem") as View) || "lich"
  const setView = (v: View) => setParams((p) => (p.set("xem", v), p), { replace: true })
  return (
    <div className="flex flex-col gap-4">
      <Segmented<View>
        label="Chế độ xem"
        value={view}
        onChange={setView}
        options={[
          { value: "lich", label: "Lịch làm" },
          { value: "ngay", label: "Chấm công" },
          { value: "thang", label: <><span className="sm:hidden">Tháng</span><span className="hidden sm:inline">Theo tháng</span></> },
          { value: "viec", label: "Việc & KPI" },
          { value: "ds", label: <><span className="sm:hidden">DS</span><span className="hidden sm:inline">Danh sách</span></> },
        ]}
      />
      {view === "lich" ? (
        <ScheduleBoard type="staff" />
      ) : view === "thang" ? (
        <MonthView />
      ) : view === "viec" ? (
        <div className="flex flex-col gap-4">
          <KpiPanel />
          <TasksPanel />
        </div>
      ) : view === "ds" ? (
        <ListView />
      ) : (
        <DayView />
      )}
    </div>
  )
}
