/* Học viên tiềm năng (vLead của app cũ): theo dõi khách tư vấn tới khi chốt, chuyển thành học viên. */
import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { toast } from "sonner"
import { BellRing, Columns3, MoreHorizontal, Pencil, Phone, Plus, Table2, Trash2, UserPlus, UserX, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, EmptyState, SearchInput, StatCard, Subject, Toolbar } from "@/components/common"
import { FormDialog, type Values } from "@/components/form-dialog"
import { DataTable, Pagination } from "@/components/reports/data-table"
import { FollowUpBadge, LeadBoard } from "@/components/leads/kanban"
import { byUrgency, followUp } from "@/components/leads/follow-up"
import { Segmented } from "@/components/schedule/shared"
import { LEAD_STATUSES, SOURCES, SUBJECTS, subjectDot } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { genCode, live, peopleOptions } from "@/lib/domain"
import { matches, phoneFmt, today, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Lead } from "@/lib/types"
import { cn } from "@/lib/utils"

const PAGE = 25
const TONE: Record<string, "warning" | "success" | "danger" | undefined> = {
  "Chưa phản hồi": "warning",
  "Thành công": "success",
  "Không thành công": "danger",
}
const TEXT: Record<string, string> = {
  "Chưa phản hồi": "text-[var(--warning)]",
  "Đang tư vấn": "text-foreground",
  "Thành công": "text-[var(--success)]",
  "Không thành công": "text-[var(--error-strong)]",
}
const seqNum = (l: Lead) => Number(l.seq) || 0

function StatusSelect({ lead, onChange, className }: { lead: Lead; onChange: (v: string) => void; className?: string }) {
  return (
    <Select value={lead.status} onValueChange={onChange}>
      <SelectTrigger size="sm" className={cn("w-40 font-medium", TEXT[lead.status], className)} aria-label={`Trạng thái của ${lead.name}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LEAD_STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const NONE = "__none"
const EMPTY_TONE = "border-[var(--warning)]/40 text-[var(--warning)]"

/** Nguồn khách (nền tảng / kênh biết đến trung tâm), sửa ngay trên dòng. Chưa rõ thì tô vàng để nhắc. */
function SourceSelect({ lead, onChange, className }: { lead: Lead; onChange: (v: string) => void; className?: string }) {
  const opts = lead.source && !SOURCES.includes(lead.source) ? [...SOURCES, lead.source] : SOURCES
  return (
    <Select value={lead.source || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <SelectTrigger size="sm" className={cn("w-36", !lead.source && EMPTY_TONE, className)} aria-label={`Nguồn của ${lead.name}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Chưa rõ nguồn</SelectItem>
        {opts.map((s) => (
          <SelectItem key={s} value={s}>
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Người tư vấn / chốt (nhân viên hoặc giáo viên), sửa ngay trên dòng. */
function AdvisorSelect({ lead, options, onChange, className }: { lead: Lead; options: { value: string; label: string }[]; onChange: (v: string) => void; className?: string }) {
  return (
    <Select value={lead.advisor || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <SelectTrigger size="sm" className={cn("w-40", !lead.advisor && EMPTY_TONE, className)} aria-label={`Người tư vấn của ${lead.name}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Chưa có tư vấn</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export default function LeadsPage() {
  const m = useM()
  const mut = useMutations()
  const navigate = useNavigate()
  const [filter, setFilter] = useState("")
  const [q, setQ] = useState("")
  const [page, setPage] = useState(1)
  const [edit, setEdit] = useState<Lead | "new" | null>(null)
  const [converting, setConverting] = useState<string | null>(null)
  const [callback, setCallback] = useState(false)
  const [noAdvisor, setNoAdvisor] = useState(false)
  const [params, setParams] = useSearchParams()
  const xem = params.get("xem")
  const view: "bang" | "cot" = xem === "cot" || xem === "bang" ? xem : typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches ? "cot" : "bang"
  const setView = (v: "bang" | "cot") => setParams((p) => (p.set("xem", v), p), { replace: true })

  /* Link từ ô tìm nhanh: ?q=<tên> điền sẵn ô tìm, ?them=1 mở form thêm. Dùng xong thì gỡ. */
  const qParam = params.get("q")
  const themParam = params.get("them")
  useEffect(() => {
    if (qParam === null && !themParam) return
    if (qParam !== null) {
      setQ(qParam)
      setFilter("")
      setCallback(false)
      setNoAdvisor(false)
      setPage(1)
    }
    if (themParam) setEdit("new")
    setParams(
      (p) => {
        p.delete("q")
        p.delete("them")
        return p
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qParam, themParam])

  const all = live(m.db.leads)
  const won = all.filter((l) => l.status === "Thành công").length
  const dueCount = all.filter((l) => followUp(l)).length
  const noAdvisorCount = all.filter((l) => !l.advisor).length
  const advisorOpts = (cur?: string) => peopleOptions(m, true, cur)
  /* Lọc chung cho cả hai chế độ xem (tìm + cần gọi lại); bảng lọc thêm theo trạng thái. */
  const searched = useMemo(
    () => all.filter((l) => (!callback || followUp(l)) && (!noAdvisor || !l.advisor) && matches(q, l.name, l.phone, l.parent, l.subject, l.advisor, l.source, l.note)),
    [all, callback, noAdvisor, q],
  )
  const rows = useMemo(() => searched.filter((l) => !filter || l.status === filter).sort(byUrgency), [searched, filter])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const cur = Math.min(page, pages)
  const shown = rows.slice((cur - 1) * PAGE, cur * PAGE)

  const setStatus = (l: Lead, status: string) =>
    void mut.patch("leads", l.id, {
      status,
      ...(status === "Thành công" && !l.converted_date ? { converted_date: today() } : {}),
    })

  const toStudent = async (l: Lead) => {
    setConverting(l.id)
    try {
      const id = crypto.randomUUID()
      const base = { id, name: l.name, subject: l.subject && SUBJECTS.includes(l.subject) && l.subject !== "Khác" ? l.subject : "Piano nhóm", reg_year: new Date().getFullYear() }
      await mut.save("students", {
        ...base,
        phone: l.phone,
        parent: l.parent,
        level: "Basics",
        package_sessions: 8,
        package_fee: 0,
        opening_balance: 0,
        code: genCode(base, m.db.students),
        code_manual: false,
        lead_id: l.id,
        source: l.source ?? "",
        meta: {},
      })
      await mut.patch("leads", l.id, { status: "Thành công", converted: true, converted_date: l.converted_date ?? today() })
      toast.success(`Đã thêm ${l.name} vào Học viên, nhớ nhập học phí gói`, { action: { label: "Mở Học viên", onClick: () => navigate("/hoc-vien") } })
    } finally {
      setConverting(null)
    }
  }

  const ConvertButton = ({ l }: { l: Lead }) =>
    l.status === "Thành công" && !l.converted ? (
      <Button size="sm" isLoading={converting === l.id} onClick={() => void toStudent(l)}>
        {converting === l.id ? null : <UserPlus />} Chuyển thành học viên
      </Button>
    ) : null

  const RowMenu = ({ l }: { l: Lead }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác với ${l.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {l.phone ? (
          <DropdownMenuItem asChild>
            <a href={`tel:${l.phone.split(",")[0].replace(/\s/g, "")}`}>
              <Phone /> Gọi {phoneFmt(l.phone.split(",")[0])}
            </a>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => setEdit(l)}>
          <Pencil /> Sửa thông tin
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => void mut.trash("leads", l.id, "học viên tiềm năng")}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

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
            active={filter === s}
            onClick={() => {
              setFilter(filter === s ? "" : s)
              setPage(1)
              if (filter !== s && view === "cot") setView("bang")
            }}
          />
        ))}
        <div className="col-span-2 lg:col-span-1">
          <StatCard label="Tổng · tỉ lệ chốt" value={`${all.length} · ${all.length ? Math.round((won * 100) / all.length) : 0}%`} sub={filter ? `Đang lọc: ${filter}. Bấm lại ô để bỏ lọc.` : "Bấm vào ô trạng thái để lọc"} />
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
          <SearchInput
            value={q}
            onChange={(v) => {
              setQ(v)
              setPage(1)
            }}
            placeholder="Tìm tên, SĐT…"
            className="sm:w-80"
          />
          <Button variant="default" className="sm:ml-auto" onClick={() => setEdit("new")}>
            <Plus /> Thêm học viên tiềm năng
          </Button>
        </Toolbar>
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
        </div>
      </div>

      {view === "cot" ? (
        searched.length ? (
          <LeadBoard
            leads={searched}
            onStatus={setStatus}
            onEdit={(l) => setEdit(l)}
            onTrash={(l) => void mut.trash("leads", l.id, "học viên tiềm năng")}
            onConvert={(l) => void toStudent(l)}
            converting={converting}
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
              action={
                <Button
                  onClick={() => {
                    setQ("")
                    setCallback(false)
                    setNoAdvisor(false)
                  }}
                >
                  Xoá lọc
                </Button>
              }
            />
          </Card>
        )
      ) : null}

      <Card className={cn("overflow-hidden", view === "cot" && "hidden")}>
        {rows.length ? (
          <>
            <DataTable
              rows={shown}
              rowKey={(l) => l.id}
              cols={[
                { key: "d", head: "Ngày", cell: (l) => (l.contact_date ? vd(l.contact_date) : <span className="text-muted">—</span>), className: "hidden whitespace-nowrap 2xl:table-cell" },
                {
                  key: "n",
                  head: "Học viên",
                  cell: (l) => (
                    <div className="min-w-0">
                      <p className="max-w-52 truncate font-medium" title={l.name}>{l.name}</p>
                      {l.phone || l.parent ? (
                        <p className="max-w-52 truncate text-xs text-muted tabular-nums">{[l.phone ? phoneFmt(l.phone) : "", l.parent ? `PH: ${l.parent}` : ""].filter(Boolean).join(" · ")}</p>
                      ) : null}
                    </div>
                  ),
                },
                { key: "s", head: "Môn", cell: (l) => <Subject name={l.subject} className="whitespace-nowrap" />, className: "hidden xl:table-cell" },
                { key: "src", head: "Nguồn", cell: (l) => <SourceSelect lead={l} onChange={(v) => void mut.patch("leads", l.id, { source: v })} /> },
                { key: "a", head: "Tư vấn", cell: (l) => <AdvisorSelect lead={l} options={advisorOpts(l.advisor)} onChange={(v) => void mut.patch("leads", l.id, { advisor: v })} /> },
                { key: "st", head: "Trạng thái", cell: (l) => <StatusSelect lead={l} onChange={(v) => setStatus(l, v)} /> },
                {
                  key: "h",
                  head: "Hẹn",
                  cell: (l) =>
                    followUp(l) ? (
                      <div className="flex flex-col items-start gap-0.5">
                        <FollowUpBadge l={l} />
                        <span className="text-xs text-muted tabular-nums">{vd(l.follow_up_date)}</span>
                      </div>
                    ) : l.follow_up_date ? (
                      vd(l.follow_up_date)
                    ) : (
                      <span className="text-muted">—</span>
                    ),
                  className: "whitespace-nowrap",
                },
                { key: "o", head: "Ghi chú", cell: (l) => (l.note ? <span className="line-clamp-1 max-w-48 text-muted" title={l.note}>{l.note}</span> : <span className="text-muted">—</span>), className: "hidden 2xl:table-cell" },
                {
                  key: "x",
                  head: <span className="sr-only">Thao tác</span>,
                  cell: (l) => (
                    <div className="flex items-center justify-end gap-1">
                      <ConvertButton l={l} />
                      <RowMenu l={l} />
                    </div>
                  ),
                  align: "right",
                },
              ]}
              mobile={(l) => (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{l.name}</p>
                      <p className="mt-0.5 text-xs text-pretty text-muted">
                        <span className={cn("mr-1.5 inline-block size-2 rounded-full align-middle", subjectDot(l.subject))} aria-hidden />
                        {[l.subject || "—", l.phone ? phoneFmt(l.phone) : "", l.parent ? `PH: ${l.parent}` : ""].filter(Boolean).join(" · ")}
                      </p>
                      {l.follow_up_date ? <p className="mt-0.5 text-xs text-muted">Hẹn {vd(l.follow_up_date)}</p> : null}
                      {followUp(l) ? (
                        <div className="mt-1">
                          <FollowUpBadge l={l} />
                        </div>
                      ) : null}
                    </div>
                    <RowMenu l={l} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusSelect lead={l} onChange={(v) => setStatus(l, v)} className="h-10 w-full" />
                    <div className="grid w-full grid-cols-2 gap-2">
                      <SourceSelect lead={l} onChange={(v) => void mut.patch("leads", l.id, { source: v })} className="h-10 w-full" />
                      <AdvisorSelect lead={l} options={advisorOpts(l.advisor)} onChange={(v) => void mut.patch("leads", l.id, { advisor: v })} className="h-10 w-full" />
                    </div>
                    <ConvertButton l={l} />
                  </div>
                </div>
              )}
            />
            <Pagination page={cur} pageSize={PAGE} total={rows.length} onPage={setPage} unit="học viên tiềm năng" />
          </>
        ) : (
          <EmptyState
            icon={Users}
            title={all.length ? "Không có học viên tiềm năng nào khớp" : "Chưa có học viên tiềm năng"}
            description={all.length ? "Thử từ khoá khác hoặc bỏ lọc trạng thái." : "Thêm người đang được tư vấn để theo dõi tới khi chốt."}
            action={
              all.length ? (
                <Button
                  onClick={() => {
                    setQ("")
                    setFilter("")
                    setCallback(false)
                    setNoAdvisor(false)
                  }}
                >
                  Xoá lọc
                </Button>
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
          { key: "source", label: "Nguồn", type: "select", half: true, allowEmpty: "Chưa rõ", options: (editing?.source && !SOURCES.includes(editing.source) ? [...SOURCES, editing.source] : SOURCES).map((x) => ({ value: x, label: x })), hint: "Nền tảng, kênh biết đến trung tâm" },
          { key: "advisor", label: "Người tư vấn, chốt", type: "select", half: true, allowEmpty: "Chưa chọn", options: peopleOptions(m, true, editing?.advisor), hint: "Nhân viên hoặc giáo viên" },
          { key: "contact_date", label: "Ngày liên hệ", type: "date", half: true },
          { key: "follow_up_date", label: "Hẹn gọi lại, học thử", type: "date", half: true },
          { key: "note", label: "Ghi chú", type: "textarea", placeholder: "Lý do chưa đăng ký, đã học thử…" },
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
    </div>
  )
}
