/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Học viên tiềm năng (vLead của app cũ): theo dõi khách tư vấn tới khi chốt, chuyển thành học viên.
   Dòng / thẻ chỉ để xem (tên, SĐT, môn, nguồn, trạng thái, ghi chú cuối) + Gọi · Zalo · ⋯;
   bấm vào mở hồ sơ khách bên phải để đổi trạng thái, tư vấn, nguồn, hẹn, ghi chú. */
import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { BellRing, CalendarRange, CircleCheckBig, CircleX, Columns3, MessageCircle, PhoneMissed, Plus, Table2, Target, Users, UserX, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, DateRangePicker, EmptyState, SearchInput, StatCard, Subject, Table, Td, Th, Toolbar, Tr } from "@/components/common"
import { ClearFilters, FilterBar, FilterSelect, ResultCount, countBy, useUrlFilters } from "@/components/filter-bar"
import { FormDialog, type Values } from "@/components/form-dialog"
import { Pagination } from "@/components/reports/data-table"
import { LeadQuickActions, firstPhone, lastNote } from "@/components/leads/contact"
import { FollowUpBadge, LeadBoard } from "@/components/leads/kanban"
import { TrialDialog } from "@/components/leads/trial"
import { LeadSheet } from "@/components/leads/lead-sheet"
import { PlatformBadge, PlatformIcon } from "@/components/platform-icon"
import { byUrgency, followUp } from "@/components/leads/follow-up"
import { Segmented } from "@/components/schedule/shared"
import { EnrollWizard } from "@/components/students/enroll-wizard"
import { LEAD_STATUSES, SOURCES, SUBJECTS, subjectDot } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { live, peopleOptions } from "@/lib/domain"
import { matches, phoneFmt, shiftDate, today, vd, vnCompare } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Lead } from "@/lib/types"
import { cn } from "@/lib/utils"
import { PersonAvatar } from "@/components/person-avatar"

const PAGE = 25
const TONE: Record<string, "warning" | "success" | "danger" | undefined> = {
  "Chưa phản hồi": "warning",
  "Thành công": "success",
  "Không thành công": "danger",
}
const seqNum = (l: Lead) => Number(l.seq) || 0

const STATUS_ICON: Record<string, LucideIcon> = {
  "Chưa phản hồi": PhoneMissed,
  "Đang tư vấn": MessageCircle,
  "Thành công": CircleCheckBig,
  "Không thành công": CircleX,
}

export default function LeadsPage() {
  const m = useM()
  const mut = useMutations()
  const [filter, setFilter] = useState("")
  /* Bộ lọc trên URL: ?q= &nguon= (__none = chưa rõ) &mon= &tv= (người tư vấn) &tu=&den= (ngày liên hệ) */
  const f = useUrlFilters(["q", "nguon", "mon", "tv", "tu", "den"] as const)
  const q = f.get("q")
  const setQ = (v: string) => f.set("q", v)
  const nguon = f.get("nguon")
  const monF = f.get("mon")
  const tv = f.get("tv")
  const isDay = (x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x)
  const rangeOn = isDay(f.get("tu")) && isDay(f.get("den"))
  const tu = rangeOn ? f.get("tu") : ""
  const den = rangeOn ? f.get("den") : ""
  const [page, setPage] = useState(1)
  const [edit, setEdit] = useState<Lead | "new" | null>(null)
  /** Khách đang được đăng ký thành học viên (mở luồng Đăng ký học viên, điền sẵn từ khách) */
  const [enrollLead, setEnrollLead] = useState<Lead | null>(null)
  /** Khách đang mở hồ sơ (ô trượt phải) */
  const [openId, setOpenId] = useState<string | null>(null)
  const [callback, setCallback] = useState(false)
  const [noAdvisor, setNoAdvisor] = useState(false)
  const [params, setParams] = useSearchParams()
  const xem = params.get("xem")
  const view: "bang" | "cot" = xem === "cot" || xem === "bang" ? xem : typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches ? "cot" : "bang"
  const setView = (v: "bang" | "cot") => setParams((p) => (p.set("xem", v), p), { replace: true })

  /* Link từ ô tìm nhanh: ?q=<tên> điền sẵn ô tìm, ?them=1 mở form thêm. Dùng xong thì gỡ. */
  const themParam = params.get("them")
  useEffect(() => {
    if (!themParam) return
    setEdit("new")
    setParams(
      (p) => {
        p.delete("them")
        return p
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themParam])
  useEffect(() => setPage(1), [q, nguon, monF, tv, tu, den])

  const all = live(m.db.leads)
  const won = all.filter((l) => l.status === "Thành công").length
  const dueCount = all.filter((l) => followUp(l)).length
  const noAdvisorCount = all.filter((l) => !l.advisor).length
  /* Lọc chung cho cả hai chế độ xem (tìm + cần gọi lại); bảng lọc thêm theo trạng thái. */
  const searched = useMemo(
    () =>
      all.filter(
        (l) =>
          (!callback || followUp(l)) &&
          (!noAdvisor || !l.advisor) &&
          (!nguon || (nguon === "__none" ? !l.source : l.source === nguon)) &&
          (!monF || l.subject === monF) &&
          (!tv || l.advisor === tv) &&
          (!rangeOn || (!!l.contact_date && l.contact_date >= tu && l.contact_date <= den)) &&
          matches(q, l.name, l.phone, l.parent, l.subject, l.advisor, l.source, l.note),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, callback, noAdvisor, q, nguon, monF, tv, rangeOn, tu, den],
  )
  const sourceCounts = countBy(all, (l) => l.source || "__none")
  const subjectCounts = countBy(all, (l) => l.subject)
  const advisorCounts = countBy(all.filter((l) => l.advisor), (l) => l.advisor)
  const anyFilter = f.active || callback || noAdvisor || !!filter
  const clearAll = () => {
    f.clear()
    setCallback(false)
    setNoAdvisor(false)
    setFilter("")
    setPage(1)
  }
  const rows = useMemo(() => searched.filter((l) => !filter || l.status === filter).sort(byUrgency), [searched, filter])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const cur = Math.min(page, pages)
  const shown = rows.slice((cur - 1) * PAGE, cur * PAGE)

  const setStatus = (l: Lead, status: string) =>
    void mut.patch("leads", l.id, {
      status,
      ...(status === "Thành công" && !l.converted_date ? { converted_date: today() } : {}),
    })

  /* Chuyển thành học viên = mở luồng Đăng ký học viên (hồ sơ → xếp lớp → phiếu), điền sẵn từ khách. */
  const toStudent = (l: Lead) => setEnrollLead(l)
  const [trialLead, setTrialLead] = useState<Lead | null>(null)

  const actions = {
    onEdit: (l: Lead) => setEdit(l),
    onConvert: (l: Lead) => toStudent(l),
    onTrial: (l: Lead) => setTrialLead(l),
    onTrash: (l: Lead) => {
      setOpenId(null)
      void mut.trash("leads", l.id, "học viên tiềm năng")
    },
  }

  const editing = edit && edit !== "new" ? edit : null
  const nextSeq = () => String(Math.max(0, ...all.map(seqNum)) + 1).padStart(2, "0")

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {LEAD_STATUSES.map((s) => (
          <StatCard
            key={s}
            label={s}
            value={all.filter((l) => l.status === s).length}
            tone={TONE[s]}
            icon={STATUS_ICON[s]}
            active={filter === s}
            onClick={() => {
              setFilter(filter === s ? "" : s)
              setPage(1)
              if (filter !== s && view === "cot") setView("bang")
            }}
          />
        ))}
        <div className="col-span-2 lg:col-span-1">
          <StatCard icon={Target} label="Tổng · tỉ lệ chốt" value={`${all.length} · ${all.length ? Math.round((won * 100) / all.length) : 0}%`} sub={filter ? `Đang lọc: ${filter}. Bấm lại ô để bỏ lọc.` : "Bấm vào ô trạng thái để lọc"} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Toolbar>
          <Segmented
            label="Chế độ xem"
            value={view}
            onChange={setView}
            options={[
              { value: "bang", label: <span className="flex items-center gap-1.5"><Table2 className="size-4" aria-hidden />Bảng</span> },
              { value: "cot", label: <span className="flex items-center gap-1.5"><Columns3 className="size-4" aria-hidden />Cột</span> },
            ]}
          />
          <SearchInput value={q} onChange={setQ} placeholder="Tìm tên, SĐT, ghi chú…" className="sm:w-80" />
          <Button variant="default" className="sm:ml-auto" onClick={() => setEdit("new")}>
            <Plus /> Thêm học viên tiềm năng
          </Button>
        </Toolbar>
        <FilterBar>
          <FilterSelect
            label="Lọc theo nguồn"
            allLabel="Mọi nguồn"
            value={nguon}
            onChange={(v) => f.set("nguon", v)}
            options={[
              ...SOURCES.filter((x) => sourceCounts.has(x) || x === nguon).map((x) => ({ value: x, label: x, count: sourceCounts.get(x) ?? 0, icon: <PlatformIcon name={x} /> })),
              { value: "__none", label: "Chưa rõ nguồn", count: sourceCounts.get("__none") ?? 0, icon: <PlatformIcon name={null} /> },
            ]}
          />
          <FilterSelect
            label="Lọc theo môn quan tâm"
            allLabel="Mọi môn"
            value={monF}
            onChange={(v) => f.set("mon", v)}
            options={[...subjectCounts.keys()].filter(Boolean).sort(vnCompare).map((x) => ({ value: x, label: x, count: subjectCounts.get(x) }))}
          />
          <FilterSelect
            label="Lọc theo người tư vấn"
            allLabel="Mọi người tư vấn"
            value={tv}
            onChange={(v) => f.set("tv", v)}
            className="col-span-2 sm:col-auto sm:w-44"
            options={[...advisorCounts.keys()].sort(vnCompare).map((x) => ({ value: x, label: x, count: advisorCounts.get(x) }))}
          />
          {rangeOn ? (
            <DateRangePicker from={tu} to={den} onChange={(a, b) => f.setMany({ tu: a, den: b })} className="col-span-2 sm:min-w-56" />
          ) : (
            <Button variant="outline" className="col-span-2 sm:col-auto" onClick={() => f.setMany({ tu: shiftDate(today(), -29), den: today() })}>
              <CalendarRange /> Ngày liên hệ
            </Button>
          )}
          <ClearFilters show={anyFilter} onClear={clearAll} />
        </FilterBar>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={callback}
            onClick={() => {
              setCallback(!callback)
              setPage(1)
            }}
            className={cn(
              "flex h-10 w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors",
              callback ? "border-transparent bg-[var(--warning-bg)] font-medium text-[var(--warning)]" : "border-border-strong bg-surface text-foreground/80 hover:bg-button-hover",
            )}
          >
            <BellRing className="size-4" aria-hidden />
            Cần gọi lại <span className="tabular-nums">({dueCount})</span>
          </button>
          <button
            type="button"
            aria-pressed={noAdvisor}
            onClick={() => {
              setNoAdvisor(!noAdvisor)
              setPage(1)
            }}
            className={cn(
              "flex h-10 w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors",
              noAdvisor ? "border-transparent bg-[var(--warning-bg)] font-medium text-[var(--warning)]" : "border-border-strong bg-surface text-foreground/80 hover:bg-button-hover",
            )}
          >
            <UserX className="size-4" aria-hidden />
            Chưa có người tư vấn <span className="tabular-nums">({noAdvisorCount})</span>
          </button>
          <ResultCount show={anyFilter} count={view === "cot" ? searched.length : rows.length} unit="khách" className="sm:ml-1" />
        </div>
      </div>

      {view === "cot" ? (
        searched.length ? (
          <LeadBoard
            leads={searched}
            onStatus={setStatus}
            onOpen={(l) => setOpenId(l.id)}
            {...actions}
            onShowAll={(st) => {
              setFilter(st)
              setPage(1)
              setView("bang")
            }}
          />
        ) : (
          <Card>
            <EmptyState
              icon={callback ? BellRing : Users}
              title={callback ? "Không có khách nào cần gọi lại" : noAdvisor ? "Khách nào cũng đã có người tư vấn" : "Không có học viên tiềm năng nào khớp"}
              description={callback ? "Khách có ngày hẹn tới hôm nay hoặc đã qua sẽ hiện ở đây." : "Thử từ khoá khác."}
              action={<Button onClick={clearAll}>Xoá lọc</Button>}
            />
          </Card>
        )
      ) : null}

      <Card className={cn("overflow-hidden", view === "cot" && "hidden")}>
        {rows.length ? (
          <>
            <Table className="hidden sm:block">
              <thead>
                <tr>
                  <Th className="hidden 2xl:table-cell">Ngày</Th>
                  <Th>Học viên</Th>
                  <Th className="hidden xl:table-cell">Môn</Th>
                  <Th>Nguồn</Th>
                  <Th>Trạng thái</Th>
                  <Th className="hidden lg:table-cell">Ghi chú</Th>
                  <Th className="w-32">
                    <span className="sr-only">Thao tác</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <Tr key={l.id} className="group cursor-pointer" onClick={() => setOpenId(l.id)}>
                    <Td className="hidden whitespace-nowrap tabular-nums 2xl:table-cell">{l.contact_date ? vd(l.contact_date) : <span className="text-muted">—</span>}</Td>
                    <Td className="w-full max-w-0 min-w-52">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PersonAvatar name={l.name} seed={l.id} size={32} />
                        <div className="min-w-0">
                          <button type="button" onClick={(e) => (e.stopPropagation(), setOpenId(l.id))} className="-my-1 block max-w-full cursor-pointer py-1 text-left text-pretty break-words font-medium hover:underline" title={l.name}>
                            {l.name}
                          </button>
                          {l.phone || l.parent ? (
                            <p className="truncate text-xs text-muted tabular-nums">{[l.phone ? phoneFmt(firstPhone(l.phone)) : "", l.parent ? `PH: ${l.parent}` : ""].filter(Boolean).join(" · ")}</p>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td className="hidden whitespace-nowrap xl:table-cell">
                      <Subject name={l.subject} />
                    </Td>
                    <Td>
                      <PlatformBadge name={l.source} />
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={TONE[l.status]}>{l.status}</Badge>
                        <FollowUpBadge l={l} />
                      </div>
                    </Td>
                    <Td className="hidden max-w-64 lg:table-cell">
                      {lastNote(l.note) ? <span className="line-clamp-2 text-xs text-pretty text-muted">{lastNote(l.note)}</span> : <span className="text-muted">—</span>}
                    </Td>
                    <Td align="right">
                      <LeadQuickActions l={l} a={actions} className="justify-end" />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <ul className="divide-y divide-border sm:hidden">
              {shown.map((l) => (
                <li key={l.id} className="group flex cursor-pointer items-start gap-3 px-4 py-3" onClick={() => setOpenId(l.id)}>
                  <PersonAvatar name={l.name} seed={l.id} size={40} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={(e) => (e.stopPropagation(), setOpenId(l.id))} className="-my-1 block max-w-full cursor-pointer py-1 text-left text-pretty break-words text-sm font-medium">
                      {l.name}
                    </button>
                    <p className="mt-0.5 text-xs text-pretty text-muted">
                      <span className={cn("mr-1.5 inline-block size-2 rounded-full align-middle", subjectDot(l.subject))} aria-hidden />
                      {[l.subject || "—", l.phone ? phoneFmt(firstPhone(l.phone)) : ""].filter(Boolean).join(" · ")}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={TONE[l.status]}>{l.status}</Badge>
                      <PlatformBadge name={l.source} className="h-5 px-1.5" />
                      <FollowUpBadge l={l} />
                    </div>
                    {lastNote(l.note) ? <p className="mt-1 line-clamp-2 text-xs text-pretty text-foreground/75">{lastNote(l.note)}</p> : null}
                  </div>
                  <LeadQuickActions l={l} a={actions} className="-mr-2" />
                </li>
              ))}
            </ul>
            <Pagination page={cur} pageSize={PAGE} total={rows.length} onPage={setPage} unit="học viên tiềm năng" />
          </>
        ) : (
          <EmptyState
            icon={Users}
            title={all.length ? "Không có học viên tiềm năng nào khớp" : "Chưa có học viên tiềm năng"}
            description={all.length ? "Thử từ khoá khác hoặc bỏ lọc trạng thái." : "Thêm người đang được tư vấn để theo dõi tới khi chốt."}
            action={
              all.length ? (
                <Button onClick={clearAll}>Xoá lọc</Button>
              ) : (
                <Button variant="default" onClick={() => setEdit("new")}>
                  <Plus /> Thêm học viên tiềm năng
                </Button>
              )
            }
          />
        )}
      </Card>

      <FormDialog
        open={!!edit}
        onOpenChange={(o) => !o && setEdit(null)}
        title={editing ? "Sửa thông tin học viên tiềm năng" : "Thêm học viên tiềm năng"}
        initial={
          editing
            ? { ...editing }
            : { name: "", phone: "", parent: "", subject: "Piano nhóm", source: "", advisor: "", status: "Chưa phản hồi", contact_date: today(), follow_up_date: "", note: "" }
        }
        fields={[
          { key: "name", label: "Tên học viên", required: true },
          { key: "phone", label: "SĐT", type: "tel", half: true },
          { key: "parent", label: "Tên phụ huynh", half: true, placeholder: "Nếu có" },
          { key: "subject", label: "Môn quan tâm", type: "select", half: true, options: SUBJECTS.map((s) => ({ value: s, label: s })) },
          { key: "status", label: "Trạng thái", type: "select", half: true, options: LEAD_STATUSES.map((s) => ({ value: s, label: s })) },
          { key: "source", label: "Nguồn", type: "select", half: true, allowEmpty: "Chưa rõ", options: (editing?.source && !SOURCES.includes(editing.source) ? [...SOURCES, editing.source] : SOURCES).map((x) => ({ value: x, label: x, icon: <PlatformIcon name={x} /> })), hint: "Nền tảng, kênh biết đến trung tâm" },
          { key: "advisor", label: "Người tư vấn, chốt", type: "select", half: true, allowEmpty: "Chưa chọn", options: peopleOptions(m, true, editing?.advisor), hint: "Nhân viên hoặc giáo viên" },
          { key: "follow_up_date", label: "Hẹn gọi lại, học thử", type: "date", half: true },
          { key: "contact_date", label: "Ngày liên hệ", type: "date", half: true, advanced: true },
          { key: "note", label: "Ghi chú", type: "textarea", placeholder: "Lý do chưa đăng ký, đã học thử…", advanced: true },
        ]}
        onSubmit={async (v: Values) => {
          const status = String(v.status || "Chưa phản hồi")
          const row = {
            ...(editing ?? { seq: nextSeq(), converted: false, converted_date: null, meta: {} }),
            name: String(v.name),
            phone: String(v.phone ?? ""),
            parent: String(v.parent ?? ""),
            subject: String(v.subject ?? ""),
            source: String(v.source ?? ""),
            advisor: String(v.advisor ?? ""),
            status,
            contact_date: (v.contact_date as string) || null,
            follow_up_date: (v.follow_up_date as string) || null,
            note: String(v.note ?? ""),
          } as Lead
          if (status === "Thành công" && !row.converted_date) row.converted_date = today()
          await mut.save("leads", row as unknown as Record<string, unknown>, editing ? "Đã lưu thông tin" : "Đã thêm học viên tiềm năng")
          if (!editing) setPage(1)
        }}
      />
      {trialLead ? <TrialDialog lead={trialLead} open onOpenChange={(o) => !o && setTrialLead(null)} /> : null}
      <EnrollWizard open={!!enrollLead} onOpenChange={(o) => !o && setEnrollLead(null)} lead={enrollLead} />
      <LeadSheet id={openId} onOpenChange={(o) => !o && setOpenId(null)} onStatus={setStatus} actions={actions} />
    </div>
  )
}
