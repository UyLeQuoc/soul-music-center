/* Tổng quan (vHome của app cũ): việc hôm nay + ai sắp hết buổi. Chủ trung tâm hay xem từ xa bằng điện thoại. */
import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { toast } from "sonner"
import { CalendarCheck, CalendarX2, GraduationCap, HandCoins, ReceiptText, Users, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, CardHeader, EmptyState, StatCard, Subject } from "@/components/common"
import { displayName, useAuth } from "@/lib/auth"
import { useMutations } from "@/lib/data"
import { live, sessionTeacherId, studentNames } from "@/lib/domain"
import { DAYS, money, thisMonth, today, weekday } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Invoice, Student } from "@/lib/types"
import { cn } from "@/lib/utils"

function TodaySchedule() {
  const m = useM()
  const date = today()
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
            return (
              <li key={c.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                <span className="w-12 shrink-0 text-sm font-semibold tabular-nums">
                  {c.start_time}
                  <span className="block text-xs font-normal text-muted">{c.end_time}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-pretty">
                    <Subject name={c.subject} className="mr-1 align-middle font-medium" />
                    <span className="text-foreground/80">· {studentNames(m, c) || "Chưa có học viên"}</span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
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

/** "Sắp hết buổi — cần báo học phí" (vDue). Dùng chung logic tạo phiếu gia hạn của app cũ (mkInv). */
function DueList() {
  const m = useM()
  const mut = useMutations()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const pending = new Set(live(m.db.invoices).filter((i) => !i.paid).map((i) => i.student_id))
  const due = m.students
    .filter((s) => (m.remaining.get(s.id) ?? 0) <= 1)
    .sort((a, b) => (m.remaining.get(a.id) ?? 0) - (m.remaining.get(b.id) ?? 0) || a.name.localeCompare(b.name, "vi"))

  const makeInvoice = async (s: Student) => {
    setBusy(s.id)
    try {
      await mut.save<Partial<Invoice> & Record<string, unknown>>("invoices", {
        student_id: s.id,
        issue_date: today(),
        kind: "renew",
        sessions: s.package_sessions || 8,
        base_fee: s.package_fee || 0,
        discount_pct: 0,
        deduction: 0,
        amount: s.package_fee || 0,
        paid: false,
        paid_date: null,
        method: "",
        collector: "",
        maker: displayName(profile) || m.settings.default_maker || "Quản lý",
        advisor: "",
        note: "",
        meta: {},
      })
      toast.success(`Đã tạo phiếu báo cho ${s.name}`, { action: { label: "Mở Học phí", onClick: () => navigate("/hoc-phi") } })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card className="min-w-0">
      <CardHeader title="Sắp hết buổi, cần báo học phí" description={due.length ? `${due.length} học viên còn 1 buổi trở xuống` : undefined} />
      {due.length ? (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {due.map((s) => {
            const rem = m.remaining.get(s.id) ?? 0
            return (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{s.name}</p>
                  <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted">
                    <Subject name={s.subject} />
                    <span className={cn("shrink-0 tabular-nums", rem <= 0 ? "font-medium text-[var(--error-strong)]" : "text-[var(--warning)]")}>· còn {rem} buổi</span>
                  </p>
                </div>
                {pending.has(s.id) ? (
                  <Badge tone="warning">Đã báo, chờ thu</Badge>
                ) : (
                  <Button size="sm" isLoading={busy === s.id} onClick={() => void makeInvoice(s)}>
                    Tạo phiếu báo
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState icon={HandCoins} title="Chưa có học viên nào sắp hết buổi" />
      )}
    </Card>
  )
}

export default function OverviewPage() {
  const m = useM()
  const mo = thisMonth()
  const invs = live(m.db.invoices)
  const collected = invs.filter((i) => i.paid && i.paid_date?.startsWith(mo)).reduce((a, i) => a + (Number(i.amount) || 0), 0)
  const owe = invs.filter((i) => !i.paid)
  const oweSum = owe.reduce((a, i) => a + (Number(i.amount) || 0), 0)
  const todayCount = m.classes.filter((c) => c.weekday === weekday(today())).length
  const moneyValue = (n: number) => <span className="text-xl sm:text-2xl">{money(n)}</span>

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Học viên" value={m.students.length} icon={Users} />
        <StatCard label="Giáo viên" value={m.teachers.length} icon={GraduationCap} />
        <StatCard label="Buổi hôm nay" value={todayCount} icon={CalendarCheck} />
        <StatCard label="Đã thu tháng này" value={moneyValue(collected)} tone="success" icon={Wallet} />
        <div className="col-span-2 lg:col-span-1">
          <StatCard label="Chờ thu" value={moneyValue(oweSum)} sub={owe.length ? `${owe.length} phiếu chưa thu` : "Không có phiếu chờ thu"} tone={owe.length ? "danger" : undefined} icon={ReceiptText} />
        </div>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <TodaySchedule />
        <DueList />
      </div>
      {!m.students.length ? (
        <Card>
          <EmptyState title="Bắt đầu nhập dữ liệu" description="Thêm giáo viên, rồi học viên (nhập số buổi còn lại theo sổ cũ), rồi các buổi học ở Lịch học." />
        </Card>
      ) : null}
    </div>
  )
}
