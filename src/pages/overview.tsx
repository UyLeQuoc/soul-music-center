/* Tổng quan: "Việc cần làm hôm nay" đứng đầu (chủ trung tâm hay xem từ xa bằng điện thoại),
   rồi một hàng số liệu gọn, rồi lịch hôm nay. */
import { Fragment, useState, type ReactNode } from "react"
import { Link, useNavigate } from "react-router"
import { CalendarCheck, CalendarX2, CircleCheckBig, PhoneCall } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, CardHeader, EmptyState, Subject } from "@/components/common"
import { useMakeRenew } from "@/components/fees/invoice-forms"
import { useNow } from "@/components/overview/use-now"
import { StudentLink } from "@/components/student-panel"
import { StudentStatusBadge, useApplyStatus } from "@/components/students/status"
import { effectiveTeacherStatus, holdsDue, live, sessionTeacherId } from "@/lib/domain"
import { DAYS, money, phoneFmt, thisMonth, timeToMin, vd, vdShort, weekday } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow, Student } from "@/lib/types"
import { cn } from "@/lib/utils"

const CLOSED = new Set(["Thành công", "Không thành công"])
const PREVIEW = 4

/** Một nhóm việc trong khối "Việc cần làm hôm nay": tiêu đề + số, tối đa vài dòng, "Xem tất cả". */
function TodoGroup<T>({ title, count, meta, items, render, empty }: {
  title: string
  count: number
  meta?: ReactNode
  items: T[]
  render: (x: T) => ReactNode
  empty?: ReactNode
}) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, PREVIEW)
  return (
    <div className="flex min-w-0 flex-col border-t border-border px-4 py-3 sm:px-5 lg:[&:nth-child(even)]:border-l">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-secondary px-1.5 text-xs font-medium tabular-nums">{count}</span>
        {meta ? <span className="ml-auto shrink-0 text-xs text-muted tabular-nums">{meta}</span> : null}
      </div>
      {items.length ? (
        <ul className="mt-1 flex flex-col">
          {shown.map(render)}
        </ul>
      ) : null}
      {empty}
      {items.length > PREVIEW ? (
        <Button variant="ghost" size="sm" className="mt-1 self-start" onClick={() => setAll(!all)}>
          {all ? "Thu gọn" : `Xem tất cả ${items.length}`}
        </Button>
      ) : null}
    </div>
  )
}

function Row({ children, action }: { children: ReactNode; action: ReactNode }) {
  return (
    <li className="flex min-h-12 items-center gap-3 py-1.5">
      <div className="min-w-0 flex-1">{children}</div>
      <div className="shrink-0">{action}</div>
    </li>
  )
}

function TodoCard() {
  const m = useM()
  const now = useNow()
  const navigate = useNavigate()
  const makeRenew = useMakeRenew()
  const applyStatus = useApplyStatus()
  const [busy, setBusy] = useState<string | null>(null)
  const date = now.date

  // (a) Lớp hôm nay chưa điểm danh: đến giờ (bắt đầu trước 30 phút tới) đứng trước.
  const pendingClasses = m.classes
    .filter((c) => c.weekday === weekday(date) && !effectiveTeacherStatus(m, date, c.id) && m.marks(date, c.id).size === 0)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
  const dueClasses = pendingClasses.filter((c) => (timeToMin(c.start_time) ?? 0) <= now.minutes + 30)
  const laterCount = pendingClasses.length - dueClasses.length

  // (b) Học viên còn ≤ 1 buổi, chưa có phiếu chờ thu.
  const invs = live(m.db.invoices)
  const unpaid = invs.filter((i) => !i.paid).sort((a, b) => a.issue_date.localeCompare(b.issue_date))
  const hasUnpaid = new Set(unpaid.map((i) => i.student_id))
  const low = m.students
    .filter((s) => !s.status && (m.remaining.get(s.id) ?? 0) <= 1 && !hasUnpaid.has(s.id))
    .sort((a, b) => (m.remaining.get(a.id) ?? 0) - (m.remaining.get(b.id) ?? 0) || a.name.localeCompare(b.name, "vi"))

  // (c) Phiếu chờ thu.
  const unpaidSum = unpaid.reduce((a, i) => a + (Number(i.amount) || 0), 0)

  // (d) Khách hẹn gọi lại hôm nay hoặc đã quá hẹn.
  const calls = live(m.db.leads)
    .filter((l) => l.follow_up_date && l.follow_up_date <= date && !CLOSED.has(l.status))
    .sort((a, b) => (a.follow_up_date ?? "").localeCompare(b.follow_up_date ?? ""))

  // (e) Bảo lưu sắp hết hạn (≤ 7 ngày) hoặc đã hết hạn.
  const holds = holdsDue(m, date)

  const total = dueClasses.length + low.length + unpaid.length + calls.length + holds.length
  const groups: ReactNode[] = []

  if (pendingClasses.length)
    groups.push(
      <TodoGroup<ClassRow>
        key="classes"
        title="Lớp chưa điểm danh"
        count={dueClasses.length}
        items={dueClasses}
        empty={
          laterCount ? (
            <p className="mt-1 text-xs text-muted">
              {dueClasses.length ? "Còn" : "Chưa tới giờ:"} {laterCount} lớp muộn hơn trong ngày
            </p>
          ) : null
        }
        render={(c) => (
          <Row
            key={c.id}
            action={
              <Button size="sm" asChild>
                <Link to="/diem-danh">Điểm danh</Link>
              </Button>
            }
          >
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <span className="shrink-0 font-medium tabular-nums">{c.start_time}</span>
              <Subject name={c.subject} className="min-w-0" />
            </p>
            <p className="truncate text-xs text-muted">
              {c.student_ids.map((id) => m.student(id)?.name).filter(Boolean).join(", ") || "Chưa có học viên"} · {m.teacher(sessionTeacherId(m, date, c))?.name ?? "Chưa có GV"}
            </p>
          </Row>
        )}
      />,
    )

  if (low.length)
    groups.push(
      <TodoGroup
        key="low"
        title="Sắp hết buổi, chưa báo phí"
        count={low.length}
        items={low}
        render={(s) => {
          const rem = m.remaining.get(s.id) ?? 0
          return (
            <Row
              key={s.id}
              action={
                <Button
                  size="sm"
                  isLoading={busy === s.id}
                  onClick={async () => {
                    setBusy(s.id)
                    try {
                      const inv = (await makeRenew(s.id)) as { id: string } | null
                      if (inv) navigate(`/hoc-phi?phieu=${inv.id}`)
                    } finally {
                      setBusy(null)
                    }
                  }}
                >
                  Tạo phiếu báo
                </Button>
              }
            >
              <StudentLink id={s.id} name={s.name} className="min-h-6 text-sm" />
              <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                <Subject name={s.subject} className="min-w-0" />
                <span className={cn("shrink-0 tabular-nums", rem <= 0 ? "font-medium text-[var(--error-strong)]" : "text-[var(--warning)]")}>· còn {rem} buổi</span>
              </p>
            </Row>
          )
        }}
      />,
    )

  if (unpaid.length)
    groups.push(
      <TodoGroup
        key="unpaid"
        title="Phiếu chờ thu"
        count={unpaid.length}
        meta={money(unpaidSum)}
        items={unpaid}
        render={(i) => (
          <Row
            key={i.id}
            action={
              <Button size="sm" asChild>
                <Link to={`/hoc-phi?phieu=${i.id}`}>Mở phiếu</Link>
              </Button>
            }
          >
            <StudentLink id={i.student_id} className="min-h-6 text-sm" />
            <p className="truncate text-xs text-muted tabular-nums">
              {money(i.amount)} · lập {vdShort(i.issue_date)}
            </p>
          </Row>
        )}
      />,
    )

  if (calls.length)
    groups.push(
      <TodoGroup
        key="calls"
        title="Khách hẹn gọi lại"
        count={calls.length}
        items={calls}
        render={(l) => {
          const overdue = (l.follow_up_date ?? "") < date
          return (
            <Row
              key={l.id}
              action={
                <Button size="sm" asChild>
                  <Link to={`/tiem-nang?q=${encodeURIComponent(l.name)}`}>Mở khách</Link>
                </Button>
              }
            >
              <p className="flex min-w-0 items-center gap-2 text-sm">
                <span className="truncate font-medium">{l.name}</span>
                {overdue ? <Badge tone="danger">Quá hẹn {vdShort(l.follow_up_date)}</Badge> : <Badge tone="warning">Hôm nay</Badge>}
              </p>
              <p className="flex min-w-0 items-center gap-1.5 truncate text-xs text-muted">
                {l.phone ? (
                  <>
                    <PhoneCall className="size-3 shrink-0" aria-hidden /> {phoneFmt(l.phone)} ·
                  </>
                ) : null}
                <span className="truncate">{l.subject || "—"}</span>
              </p>
            </Row>
          )
        }}
      />,
    )

  if (holds.length)
    groups.push(
      <TodoGroup<Student>
        key="holds"
        title="Bảo lưu sắp / đã hết hạn"
        count={holds.length}
        items={holds}
        render={(s) => (
          <Row
            key={s.id}
            action={
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  isLoading={busy === `${s.id}-back`}
                  onClick={async () => {
                    setBusy(`${s.id}-back`)
                    try {
                      await applyStatus(s, "", date, "")
                    } finally {
                      setBusy(null)
                    }
                  }}
                >
                  Quay lại học
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  isLoading={busy === `${s.id}-left`}
                  onClick={async () => {
                    setBusy(`${s.id}-left`)
                    try {
                      await applyStatus(s, "left", date, "Hết bảo lưu")
                    } finally {
                      setBusy(null)
                    }
                  }}
                >
                  Nghỉ hẳn
                </Button>
              </div>
            }
          >
            <StudentLink id={s.id} name={s.name} className="min-h-6 text-sm" />
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
              <StudentStatusBadge s={s} className="h-5 px-1.5 text-[11px]" />
              {s.status_date ? <span className="truncate">từ {vdShort(s.status_date)}</span> : null}
            </p>
          </Row>
        )}
      />,
    )

  return (
    <Card className="min-w-0">
      <CardHeader
        title="Việc cần làm hôm nay"
        description={`${DAYS[weekday(date)]}, ${vd(date)} · ${total ? `${total} việc` : "đã xong hết"}`}
      />
      {groups.length ? (
        <div className="mt-3 grid grid-cols-1 lg:grid-cols-2">{groups.map((g, i) => <Fragment key={i}>{g}</Fragment>)}</div>
      ) : (
        <EmptyState icon={CircleCheckBig} title="Không còn việc gì hôm nay" description="Lớp đã điểm danh, không ai sắp hết buổi, không phiếu nào chờ thu." className="py-8" />
      )}
    </Card>
  )
}

function MiniStat({ label, value, tone, className }: { label: string; value: ReactNode; tone?: "success" | "danger"; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 rounded-xl border border-border bg-surface px-3.5 py-3", className)}>
      <span className="truncate text-xs text-muted">{label}</span>
      <span
        className={cn(
          "truncate text-lg font-semibold tabular-nums",
          tone === "success" && "text-[var(--success)]",
          tone === "danger" && "text-[var(--error-strong)]",
        )}
      >
        {value}
      </span>
    </div>
  )
}

function TodaySchedule() {
  const m = useM()
  const now = useNow()
  const date = now.date
  const wd = weekday(date)
  const list = m.classes.filter((c) => c.weekday === wd).sort((a, b) => a.start_time.localeCompare(b.start_time))
  return (
    <Card className="min-w-0">
      <CardHeader
        title={`Lịch hôm nay · ${DAYS[wd]}`}
        description={list.length ? `${list.length} buổi theo lịch` : undefined}
        actions={
          <Button variant="default" asChild className="hidden sm:inline-flex">
            <Link to="/diem-danh">
              <CalendarCheck /> Điểm danh hôm nay
            </Link>
          </Button>
        }
      />
      <div className="px-4 pt-3 sm:hidden">
        <Button variant="default" asChild className="w-full">
          <Link to="/diem-danh">
            <CalendarCheck /> Điểm danh hôm nay
          </Link>
        </Button>
      </div>
      {list.length ? (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {list.map((c) => {
            const s = m.session(date, c.id)
            const tid = sessionTeacherId(m, date, c)
            const off = s?.teacher_status === "A"
            const sub = !!(c.teacher_id && tid && tid !== c.teacher_id)
            const start = timeToMin(c.start_time) ?? 0
            const end = timeToMin(c.end_time) ?? 0
            const ongoing = now.minutes >= start && now.minutes < end
            const done = end <= now.minutes
            return (
              <li key={c.id} className={cn("flex items-start gap-3 px-4 py-3 sm:px-5", ongoing && "bg-primary-light [&_.text-muted]:text-foreground/75")}>
                <span className={cn("w-12 shrink-0 text-sm font-semibold tabular-nums", done && "text-muted")}>
                  {c.start_time}
                  <span className="block text-xs font-normal text-muted">{c.end_time}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-pretty">
                    <Subject name={c.subject} className="mr-1.5 align-middle font-medium" />
                    {c.student_ids.length ? (
                      c.student_ids.map((id, i) => (
                        <span key={id}>
                          <span className="whitespace-nowrap">
                            {i === 0 ? <span className="text-muted">· </span> : null}
                            <StudentLink id={id} className="min-h-6 align-middle font-normal text-foreground/80" />
                            {i < c.student_ids.length - 1 ? <span className="text-muted">,</span> : null}
                          </span>{" "}
                        </span>
                      ))
                    ) : (
                      <span className="text-muted">· Chưa có học viên</span>
                    )}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
                    {ongoing ? <Badge tone="primary">Đang học</Badge> : null}
                    <span>{m.teacher(tid)?.name ?? "Chưa có GV"}</span>
                    {c.room ? <span>· {c.room}</span> : null}
                    {sub && !off ? <Badge tone="warning">thay {m.teacher(c.teacher_id)?.name}</Badge> : null}
                    {off ? <Badge tone="danger">GV nghỉ</Badge> : null}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState icon={CalendarX2} title="Hôm nay không có buổi nào theo lịch" description="Xem cả tuần ở Lịch học." />
      )}
    </Card>
  )
}

export default function OverviewPage() {
  const m = useM()
  const now = useNow()
  const mo = thisMonth()
  const invs = live(m.db.invoices)
  const collected = invs.filter((i) => i.paid && i.paid_date?.startsWith(mo)).reduce((a, i) => a + (Number(i.amount) || 0), 0)
  const owe = invs.filter((i) => !i.paid).reduce((a, i) => a + (Number(i.amount) || 0), 0)
  const todayCount = m.classes.filter((c) => c.weekday === weekday(now.date)).length

  return (
    <div className="flex flex-col gap-4">
      <TodoCard />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MiniStat label="Học viên đang học" value={m.students.filter((s) => !s.status).length} />
        <MiniStat label="Giáo viên" value={m.teachers.length} />
        <MiniStat label="Buổi hôm nay" value={todayCount} />
        <MiniStat label="Đã thu tháng này" value={money(collected)} tone="success" />
        <MiniStat label="Chờ thu" value={money(owe)} tone={owe ? "danger" : undefined} className="col-span-2 sm:col-span-2 lg:col-span-1" />
      </div>
      <TodaySchedule />
      {!m.students.length ? (
        <Card>
          <EmptyState title="Bắt đầu nhập dữ liệu" description="Thêm giáo viên, rồi học viên (nhập số buổi còn lại theo sổ cũ), rồi các buổi học ở Lịch học." />
        </Card>
      ) : null}
    </div>
  )
}
