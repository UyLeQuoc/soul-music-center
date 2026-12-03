/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Sự kiện / hoạt động marketing (v8-1: MKA, editAct, vAct). Chi phí tự cộng vào Marketing trong Tài chính;
   khách đến từ sự kiện thì ở Tiềm năng chọn Nguồn = "Sự kiện". */
import { useState } from "react"
import { CalendarHeart, MoreHorizontal, PartyPopper, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Badge, Card, CardHeader, EmptyState, SearchInput } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, NoMatch, ResultCount, countBy, useUrlFilters } from "@/components/filter-bar"
import { FormDialog, type Values } from "@/components/form-dialog"
import { DataTable } from "@/components/reports/data-table"
import { EVENT_TYPES } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { live } from "@/lib/domain"
import { matches, money, num, today, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { MarketingEvent } from "@/lib/types"

const Dash = () => <span className="text-muted">—</span>

function EventMenu({ ev, onEdit }: { ev: MarketingEvent; onEdit: () => void }) {
  const mut = useMutations()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác với hoạt động ${ev.name || ev.type}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Sửa hoạt động
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("marketing_events", ev.id, "hoạt động")}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function MarketingEvents({ a, b, label }: { a: string; b: string; label: string }) {
  const m = useM()
  const mut = useMutations()
  const [edit, setEdit] = useState<MarketingEvent | "new" | null>(null)
  const editing = edit && edit !== "new" ? edit : null
  /* Lọc trên URL (khác khoá với bài đăng): ?skq= (tên, địa điểm, ghi chú) &skloai= */
  const ef = useUrlFilters(["skq", "skloai"] as const)
  const eq = ef.get("skq")
  const eloai = ef.get("skloai")
  const inPeriod = live(m.db.marketingEvents)
    .filter((x) => x.event_date >= a && x.event_date <= b)
    .sort((x, y) => y.event_date.localeCompare(x.event_date))
  const typeCounts = countBy(inPeriod, (x) => x.type)
  const list = inPeriod.filter((x) => (!eloai || x.type === eloai) && matches(eq, x.name, x.place, x.note, x.type))
  const cost = list.reduce((x, e) => x + (Number(e.cost) || 0), 0)
  const contacts = list.reduce((x, e) => x + (Number(e.contacts) || 0), 0)
  const perContact = (c: number, n: number) => (c && n ? money(c / n) : null)

  return (
    <Card className="overflow-hidden">
      <CardHeader icon={PartyPopper}
        title={`Sự kiện / hoạt động marketing · ${label}`}
        description='Open day, workshop, tờ rơi, hợp tác trường… Chi phí tự cộng vào Marketing trong Tài chính. Khách đến từ sự kiện thì ở Tiềm năng chọn Nguồn = "Sự kiện".'
        actions={
          <Button onClick={() => setEdit("new")}>
            <Plus /> Thêm hoạt động
          </Button>
        }
      />
      {inPeriod.length ? (
        <div className="flex flex-col gap-2 px-4 pt-3 sm:px-5">
          <FilterBar>
            <SearchInput value={eq} onChange={(v) => ef.set("skq", v)} placeholder="Tìm tên, địa điểm…" className="col-span-2 sm:w-64 sm:shrink-0" />
            <FilterSelect
              label="Lọc theo loại hoạt động"
              allLabel="Mọi loại hoạt động"
              value={eloai}
              onChange={(v) => ef.set("skloai", v)}
              className="sm:w-56"
              options={[...typeCounts.keys()].map((x) => ({ value: x, label: x, count: typeCounts.get(x) }))}
            />
            <ClearFilters show={ef.active} onClear={ef.clear} />
          </FilterBar>
          <ResultCount show={ef.active} count={list.length} unit="hoạt động" />
        </div>
      ) : null}
      {inPeriod.length && !list.length ? (
        <NoMatch what="hoạt động nào" onClear={ef.clear} />
      ) : list.length ? (
        <div className="mt-3 border-t border-border">
          <DataTable
            rows={list}
            rowKey={(e) => e.id}
            cols={[
              { key: "d", head: "Ngày", className: "whitespace-nowrap", cell: (e) => vd(e.event_date) },
              { key: "t", head: "Loại", cell: (e) => <Badge>{e.type}</Badge> },
              { key: "n", head: "Tên", className: "min-w-40", cell: (e) => (e.name ? <span className="font-medium text-pretty">{e.name}</span> : <Dash />) },
              { key: "p", head: "Địa điểm / đối tác", className: "hidden xl:table-cell", cell: (e) => e.place || <Dash /> },
              { key: "a", head: "Tham dự", align: "right", cell: (e) => (e.attendees ? num(e.attendees) : <Dash />) },
              { key: "l", head: "Liên hệ", align: "right", cell: (e) => (e.contacts ? num(e.contacts) : <Dash />) },
              { key: "c", head: "Chi phí", align: "right", className: "whitespace-nowrap", cell: (e) => (e.cost ? money(e.cost) : <Dash />) },
              { key: "cp", head: "CP / liên hệ", align: "right", className: "hidden lg:table-cell whitespace-nowrap", cell: (e) => perContact(e.cost, e.contacts) ?? <Dash /> },
              { key: "o", head: "Ghi chú", className: "hidden 2xl:table-cell max-w-56", cell: (e) => (e.note ? <span className="line-clamp-2 text-muted">{e.note}</span> : <Dash />) },
              { key: "x", head: <span className="sr-only">Thao tác</span>, align: "right", cell: (e) => <EventMenu ev={e} onEdit={() => setEdit(e)} /> },
            ]}
            mobile={(e) => (
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <Badge>{e.type}</Badge>
                    <span className="tabular-nums">{vd(e.event_date)}</span>
                  </p>
                  <p className="mt-1 text-sm font-medium text-pretty">{e.name || e.type}</p>
                  <p className="mt-0.5 text-xs text-pretty text-muted tabular-nums">
                    {[e.place, e.attendees ? `${num(e.attendees)} tham dự` : "", e.contacts ? `${num(e.contacts)} liên hệ` : "", e.cost ? `chi ${money(e.cost)}` : ""].filter(Boolean).join(" · ") || "—"}
                  </p>
                </div>
                <EventMenu ev={e} onEdit={() => setEdit(e)} />
              </div>
            )}
          />
          {list.length > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-4 py-2.5 text-sm sm:px-5">
              <span className="font-medium">Tổng {list.length} hoạt động</span>
              <span className="text-muted tabular-nums">
                {num(contacts)} liên hệ · chi <span className="font-medium text-foreground">{money(cost)}</span>
                {perContact(cost, contacts) ? ` · ${perContact(cost, contacts)} / liên hệ` : ""}
              </span>
            </div>
          ) : null}
        </div>
      ) : (
        <EmptyState
          icon={CalendarHeart}
          title="Chưa có hoạt động nào trong kỳ"
          description="Ghi lại sự kiện, workshop, phát tờ rơi… kèm chi phí để biết mỗi liên hệ tốn bao nhiêu."
          action={
            <Button onClick={() => setEdit("new")}>
              <Plus /> Thêm hoạt động
            </Button>
          }
        />
      )}

      <FormDialog
        open={!!edit}
        onOpenChange={(o) => !o && setEdit(null)}
        title={editing ? "Sửa hoạt động" : "Thêm hoạt động marketing"}
        initial={editing ? { ...editing } : { event_date: today(), type: EVENT_TYPES[0], name: "", place: "", cost: 0, attendees: 0, contacts: 0, note: "" }}
        fields={[
          { key: "event_date", label: "Ngày", type: "date", required: true, half: true },
          { key: "type", label: "Loại hoạt động", type: "select", half: true, options: EVENT_TYPES.map((x) => ({ value: x, label: x })) },
          { key: "name", label: "Tên hoạt động", placeholder: "Open day Piano tháng 12" },
          { key: "place", label: "Địa điểm / đối tác", placeholder: "Sảnh Jamona City" },
          { key: "cost", label: "Chi phí", type: "money", half: true, hint: "Tự tính vào mục Tài chính" },
          { key: "attendees", label: "Số người tham dự", type: "number", half: true },
          { key: "contacts", label: "Số liên hệ thu được", type: "number", half: true, hint: "Học viên tiềm năng để lại thông tin" },
          { key: "note", label: "Ghi chú chi phí", type: "textarea", placeholder: "In tờ rơi 1.000 tờ, quà tặng, thuê địa điểm…" },
        ]}
        onSubmit={async (v: Values) => {
          const row = {
            ...(editing ?? { meta: {} }),
            event_date: String(v.event_date),
            type: String(v.type || "Khác"),
            name: String(v.name ?? ""),
            place: String(v.place ?? ""),
            cost: Number(v.cost) || 0,
            attendees: Number(v.attendees) || 0,
            contacts: Number(v.contacts) || 0,
            note: String(v.note ?? ""),
          }
          await mut.save("marketing_events", row as unknown as Record<string, unknown>, editing ? "Đã lưu hoạt động" : "Đã thêm hoạt động")
        }}
      />
    </Card>
  )
}
