/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Báo cáo theo kỳ (vRep + vOv + vTeaEval của app v5): số liệu kỳ (tuyển sinh: bài đăng MKT, khách mới, HV đăng ký mới;
   học phí; lớp học), xếp hạng chốt HV, đánh giá giáo viên,
   GV đi trễ, dạy thay. Lương GV và chi phí nằm ở Tài chính (chỉ quản trị viên); bảng điểm danh tháng ở Điểm danh. */
import { useState, type ReactNode } from "react"
import { CalendarCheck, CircleAlert, CirclePause, Clock, Download, HandCoins, Megaphone, Receipt, Repeat, Star, TrendingUp, Trophy, UserCheck, UserPlus, UserRoundPlus, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AnimatedNumber, Badge, Card, CardHeader, StatCard } from "@/components/common"
import { PeriodBar, usePeriod } from "@/components/period-bar"
import { DataTable } from "@/components/reports/data-table"
import { TEACHER_STATUS_LABEL } from "@/lib/constants"
import { useAuth } from "@/lib/auth"
import { className, closerRankingRange, effectiveTeacherStatus, live, payReport, rangeStats, subList, teacherEval, type Model } from "@/lib/domain"
import { exportExcel } from "@/lib/export-excel"
import { ClearFilters, FilterSelect, countBy, useUrlFilters } from "@/components/filter-bar"
import { DAYS_SHORT, byName, money, parseDate, vd, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { PersonAvatar } from "@/components/person-avatar"
import { StaffReport, TeacherSessions } from "@/components/reports/people-report"
import { StatDetail, type StatKind } from "@/components/reports/stat-detail"

type Range = { a: string; b: string; label: string
  /** Lọc theo giáo viên (id), rỗng = tất cả */
  gv?: string
}

/** Tuyển sinh trong kỳ: bài đăng MKT, khách tiềm năng mới, học viên đăng ký mới (phiếu "Đăng ký mới" lập trong kỳ). */
function intake(m: Model, a: string, b: string) {
  const posts = live(m.db.posts).filter((x) => x.post_date >= a && x.post_date <= b)
  const byPlatform = [...countBy(posts, (x) => x.platform || "Khác").entries()].sort((x, y) => y[1] - x[1])
  const leads = live(m.db.leads).filter((l) => !!l.contact_date && l.contact_date >= a && l.contact_date <= b)
  const won = leads.filter((l) => l.status === "Thành công").length
  const regs = live(m.db.invoices).filter((i) => i.kind === "new" && i.issue_date >= a && i.issue_date <= b && m.student(i.student_id))
  const newIds = new Set(regs.map((i) => i.student_id))
  const paidIds = new Set(regs.filter((i) => i.paid).map((i) => i.student_id))
  return { posts, byPlatform, leads, won, newStudents: newIds.size, newPaid: paidIds.size }
}

function StatGroup({ title, label, children, hint }: { title: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <section className="flex flex-col gap-2" aria-label={`${title} — ${label}`}>
      <h2 className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-muted">
        {title}
        {hint ? <span className="text-xs font-normal">· {hint}</span> : null}
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">{children}</div>
    </section>
  )
}

function Stats({ a, b, label }: Range) {
  const m = useM()
  /* Bấm một ô để xem chi tiết các dòng tạo nên con số đó. */
  const [open, setOpen] = useState<StatKind | null>(null)
  const st = rangeStats(m, a, b)
  const it = intake(m, a, b)
  const { late } = payReport(m, a, b)
  const lateSum = late.reduce((x, y) => x + y.deduct, 0)
  return (
    <div className="flex flex-col gap-4">
      <StatGroup title="Tuyển sinh và học phí" label={label} hint="bấm vào một ô để xem chi tiết">
        <StatCard
          label="Bài đăng MKT" onClick={() => setOpen("posts")}
          value={it.posts.length}
          sub={it.byPlatform.length ? it.byPlatform.slice(0, 3).map(([p, n]) => `${p} ${n}`).join(" · ") : "Chưa có bài đăng trong kỳ"}
          icon={Megaphone}
        />
        <StatCard label="Khách tiềm năng mới" onClick={() => setOpen("leads")} value={it.leads.length} sub={`thành công ${it.won}`} icon={UserPlus} />
        <StatCard
          label="Học viên đăng ký mới" onClick={() => setOpen("new")}
          value={it.newStudents}
          sub={it.newStudents ? `đã đóng học phí ${it.newPaid} · chưa đóng ${it.newStudents - it.newPaid}` : "Tính theo phiếu Đăng ký mới lập trong kỳ"}
          tone={it.newStudents ? "success" : undefined}
          icon={UserRoundPlus}
        />
        <StatCard
          label="Doanh thu" onClick={() => setOpen("revenue")}
          value={
            <span className="text-xl sm:text-2xl">
              <AnimatedNumber value={st.sum(st.paid)} money />
            </span>
          }
          sub={`Mới ${money(st.sum(st.paidNew))} · Gia hạn ${money(st.sum(st.paidRenew))}`}
          tone="success"
          icon={TrendingUp}
        />
        <StatCard
          label="Đã đóng học phí" onClick={() => setOpen("paid")}
          value={st.distinct(st.paid)}
          sub={`${st.paid.length} phiếu · mới ${st.paidNew.length} · gia hạn ${st.paidRenew.length}`}
          tone="success"
          icon={Receipt}
        />
        <StatCard
          label="Nợ học phí" onClick={() => setOpen("owe")}
          value={st.distinct(st.owe)}
          sub={`${money(st.sum(st.owe))} · ${st.owe.length} phiếu (hiện tại)`}
          tone={st.owe.length ? "danger" : undefined}
          icon={HandCoins}
        />
      </StatGroup>
      <StatGroup title="Lớp học" label={label}>
        <StatCard
          label="Buổi học đã dạy" onClick={() => setOpen("held")}
          value={st.held}
          sub={`Lịch cố định ${st.scheduled} buổi/tuần${st.teacherAbsent ? ` · GV vắng ${st.teacherAbsent}` : ""}`}
          icon={CalendarCheck}
        />
        <StatCard label="Lượt đi học" onClick={() => setOpen("present")} value={st.marks.P + st.marks.B} sub={`${st.presentStudents} học viên · học bù ${st.marks.B}`} tone="success" icon={UserCheck} />
        <StatCard
          label="Lượt nghỉ học" onClick={() => setOpen("absent")}
          value={st.marks.L + st.marks.A}
          sub={`${st.absentStudents} học viên · phép ${st.marks.L} · không phép ${st.marks.A}`}
          tone={st.marks.L + st.marks.A ? "warning" : undefined}
          icon={UserX}
        />
        <StatCard
          label="Sắp hết buổi" onClick={() => setOpen("low")}
          value={st.low.length}
          sub={st.low.length ? st.low.slice(0, 4).map((x) => x.name).join(", ") + (st.low.length > 4 ? "…" : "") : "Không có"}
          tone={st.low.length ? "warning" : undefined}
          icon={CircleAlert}
        />
        <StatCard label="Bảo lưu / nghỉ hẳn" onClick={() => setOpen("status")} value={`${st.hold} / ${st.left}`} sub="hiện tại" tone={st.hold + st.left ? "warning" : undefined} icon={CirclePause} />
        <StatCard label="GV đi trễ" onClick={() => setOpen("late")} value={`${late.length} lượt`} sub={`Trừ lương ${money(lateSum)}`} tone={late.length ? "danger" : undefined} icon={Clock} />
      </StatGroup>
      <StatDetail kind={open} a={a} b={b} label={label} onClose={() => setOpen(null)} />
    </div>
  )
}

function Ranking({ a, b, label }: Range) {
  const m = useM()
  const rows = closerRankingRange(m, a, b)
  /** Tên → id nhân viên / giáo viên, để avatar trùng với các trang khác */
  const idOf = new Map<string, string>([...m.teachers, ...m.db.staff].map((p) => [p.name, p.id]))
  return (
    <Card>
      <CardHeader icon={Trophy} title={`Xếp hạng chốt học viên — ${label}`} description="Nhân viên và giáo viên, tính từ Tiềm năng “Thành công” và phiếu “Đăng ký mới” có người tư vấn." />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(r) => r.name}
        empty="Chưa có ai được ghi là người tư vấn, chốt."
        cols={[
          { key: "i", head: "#", cell: (_, i) => <span className="text-muted tabular-nums">{i + 1}</span>, className: "w-10" },
          {
            key: "n",
            head: "Tên",
            cell: (r, i) => (
              <span className="flex items-center gap-2.5 font-medium">
                <PersonAvatar name={r.name} seed={idOf.get(r.name) ?? r.name} size={28} />
                {r.name}
                {i === 0 && r.inPeriod > 0 ? (
                  <Badge className="ml-2 bg-gold/20 text-[#6b4e0f]">
                    Dẫn đầu
                  </Badge>
                ) : null}
              </span>
            ),
          },
          { key: "r", head: "Vai trò", cell: (r) => (r.role ? <Badge>{r.role}</Badge> : <span className="text-muted">—</span>) },
          { key: "m", head: "Chốt trong kỳ", cell: (r) => <span className="font-semibold">{r.inPeriod}</span>, align: "right" },
          { key: "a", head: "Tổng cộng", cell: (r) => r.total, align: "right" },
        ]}
        mobile={(r, i) => (
          <div className="flex items-center gap-3">
            <span className="w-5 shrink-0 text-sm text-muted tabular-nums">{i + 1}</span>
            <PersonAvatar name={r.name} seed={idOf.get(r.name) ?? r.name} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.name}</p>
              <p className="text-xs text-muted">
                {r.role || "—"} · tổng {r.total}
              </p>
            </div>
            <span className="text-sm font-semibold tabular-nums">{r.inPeriod}</span>
          </div>
        )}
      />
    </Card>
  )
}

const pct = (v: number | null) => (v == null ? <span className="text-muted">—</span> : `${v}%`)
const retentionTone = (v: number | null) => (v == null ? undefined : v >= 80 ? "success" : v < 60 ? "danger" : "warning")

function TeacherEval({ a, b, label, gv }: Range) {
  const m = useM()
  const { payRows } = payReport(m, a, b)
  const rows = teacherEval(m, a, b, payRows).filter((r) => !gv || r.t.id === gv)
  const retention = (v: number | null) => {
    const tone = retentionTone(v)
    return tone ? <Badge tone={tone}>{v}%</Badge> : <span className="text-muted">—</span>
  }
  return (
    <Card>
      <CardHeader icon={Star}
        title={`Đánh giá giáo viên — ${label}`}
        description="Bấm một GV để xem lại các buổi đã dạy (dạy ai, mấy giờ, bao lâu). Giữ chân = (đang học + bảo lưu) ÷ tổng học viên từng học với GV. Các cột còn lại tính trong kỳ."
      />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(r) => r.t.id}
        detail={(r) => <TeacherSessions teacherId={r.t.id} a={a} b={b} />}
        detailLabel="Xem các buổi đã dạy"
        empty="Chưa có giáo viên."
        cols={[
          { key: "t", head: "Giáo viên", cell: (r) => <span className="flex items-center gap-2.5 font-medium whitespace-nowrap"><PersonAvatar name={r.t.name} seed={r.t.id} size={28} />{r.t.name}</span> },
          { key: "ac", head: "Đang học", cell: (r) => r.active, align: "right" },
          { key: "ho", head: "Bảo lưu", cell: (r) => r.hold, align: "right" },
          { key: "lf", head: "Nghỉ hẳn", cell: (r) => (r.left ? <span className="text-[var(--error-strong)]">{r.left}</span> : 0), align: "right" },
          { key: "rt", head: "Giữ chân", cell: (r) => retention(r.retention), align: "right" },
          { key: "n", head: "Buổi dạy", cell: (r) => r.taught, align: "right" },
          { key: "ar", head: "HV đi học", cell: (r) => pct(r.attendanceRate), align: "right", className: "hidden lg:table-cell" },
          { key: "a", head: "Nghỉ KP", cell: (r) => r.unexcused, align: "right", className: "hidden lg:table-cell" },
          { key: "rn", head: "Gia hạn", cell: (r) => r.renew, align: "right" },
          { key: "lt", head: "Đi trễ", cell: (r) => (r.late ? <span className="text-[var(--error-strong)]">{r.late}</span> : 0), align: "right", className: "hidden md:table-cell" },
          { key: "sb", head: "Dạy thay", cell: (r) => r.sub, align: "right", className: "hidden md:table-cell" },
        ]}
        mobile={(r) => (
          <div className="flex items-start gap-3">
            <PersonAvatar name={r.t.name} seed={r.t.id} size={36} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.t.name}</p>
              <p className="text-xs text-muted tabular-nums">
                Đang học {r.active} · bảo lưu {r.hold} · nghỉ {r.left}
              </p>
              <p className="text-xs text-muted tabular-nums">
                {r.taught} buổi · đi học {r.attendanceRate == null ? "—" : `${r.attendanceRate}%`} · gia hạn {r.renew}
                {r.late ? ` · trễ ${r.late}` : ""}
                {r.sub ? ` · dạy thay ${r.sub}` : ""}
              </p>
            </div>
            <span className="shrink-0">{retention(r.retention)}</span>
          </div>
        )}
      />
    </Card>
  )
}

function LateList({ a, b, label, gv }: Range) {
  const m = useM()
  const gvName = gv ? m.teacher(gv)?.name : ""
  const late = payReport(m, a, b).late.filter((r) => !gvName || r.teacher === gvName)
  return (
    <Card>
      <CardHeader icon={Clock}
        title={`Giáo viên đi trễ — ${label}`}
        description={`Trễ quá ${m.settings.late_grace_min} phút thì trừ = phút trễ × lương/giờ ÷ 60 × ${m.settings.late_penalty_pct}%. Nhập “Giờ GV đến” ở Điểm danh.`}
      />
      <DataTable
        className="mt-3"
        rows={late}
        rowKey={(r, i) => `${r.date}-${i}`}
        empty="Kỳ này chưa có lượt đi trễ nào."
        cols={[
          { key: "d", head: "Ngày", cell: (r) => vd(r.date), className: "whitespace-nowrap" },
          { key: "t", head: "Giáo viên", cell: (r) => <span className="font-medium">{r.teacher}</span> },
          { key: "c", head: "Lớp", cell: (r) => <span className="line-clamp-1">{r.cls}</span> },
          { key: "f", head: "Giờ học", cell: (r) => r.from, align: "right" },
          { key: "a", head: "Giờ đến", cell: (r) => r.arrival || "—", align: "right" },
          { key: "m", head: "Trễ", cell: (r) => <span className="text-[var(--error-strong)]">{r.minutes} phút</span>, align: "right" },
          { key: "x", head: "Trừ", cell: (r) => <span className="text-[var(--error-strong)]">{r.deduct ? `-${money(r.deduct)}` : "0 đ"}</span>, align: "right" },
        ]}
        mobile={(r) => (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.teacher}</p>
              <p className="truncate text-xs text-muted">
                {vd(r.date)} · {r.cls}
              </p>
            </div>
            <div className="shrink-0 text-right text-xs text-[var(--error-strong)] tabular-nums">
              <p>trễ {r.minutes} phút</p>
              <p>{r.deduct ? `-${money(r.deduct)}` : "0 đ"}</p>
            </div>
          </div>
        )}
      />
    </Card>
  )
}

function Subs({ a, b, label, gv }: Range) {
  const m = useM()
  const rows = subList(m)
    .filter((x) => x.date >= a && x.date <= b && (!gv || x.c.teacher_id === gv || x.s.teacher_id === gv))
    .reverse()
  const who = (x: (typeof rows)[number]) =>
    x.off && !x.sub ? (
      <span className="font-medium text-[var(--error-strong)]">Nghỉ, không có GV</span>
    ) : (
      <span className="font-medium text-[var(--warning)]">{m.teacher(x.s.teacher_id)?.name ?? "—"}</span>
    )
  return (
    <Card>
      <CardHeader icon={Repeat} title={`GV dạy thay, GV nghỉ — ${label}`} description="Lương tính cho GV thực tế đứng lớp; GV nghỉ không có lương buổi đó." />
      <DataTable
        className="mt-3"
        rows={rows}
        rowKey={(x) => `${x.date}|${x.c.id}`}
        empty="Kỳ này không có buổi dạy thay hay GV nghỉ."
        cols={[
          { key: "d", head: "Ngày", cell: (x) => `${DAYS_SHORT[parseDate(x.date).getDay()]} ${vd(x.date)}`, className: "whitespace-nowrap" },
          {
            key: "c",
            head: "Lớp",
            cell: (x) => (
              <span className="line-clamp-1">
                {className(m, x.c)} <span className="text-muted">{x.c.start_time}</span>
              </span>
            ),
          },
          { key: "o", head: "GV theo lịch", cell: (x) => m.teacher(x.c.teacher_id)?.name ?? "—" },
          { key: "n", head: "GV đứng lớp", cell: who },
          { key: "s", head: "Điểm danh GV", cell: (x) => TEACHER_STATUS_LABEL[effectiveTeacherStatus(m, x.date, x.c.id)] },
        ]}
        mobile={(x) => (
          <div className="min-w-0">
            <p className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{className(m, x.c)}</span>
              <span className="shrink-0 text-xs text-muted tabular-nums">
                {vdShort(x.date)} · {x.c.start_time}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {m.teacher(x.c.teacher_id)?.name ?? "—"} → {who(x)}
            </p>
          </div>
        )}
      />
    </Card>
  )
}

export default function ReportsPage() {
  const m = useM()
  const { isAdmin } = useAuth()
  const period = usePeriod("m")
  const [busy, setBusy] = useState(false)
  /* Lọc các bảng giáo viên (đánh giá, đi trễ, dạy thay) theo một GV: ?gv= */
  const f = useUrlFilters(["gv"] as const)
  const gv = f.get("gv")
  const r: Range = { a: period.a, b: period.b, label: period.label, gv }
  return (
    <div className="flex flex-col gap-4">
      <PeriodBar
        period={period}
        actions={
          <>
          <FilterSelect
            label="Lọc bảng giáo viên theo GV"
            allLabel="Tất cả giáo viên"
            value={gv}
            onChange={(v) => f.set("gv", v)}
            className="sm:w-44"
            options={m.teachers
              .slice()
              .sort(byName)
              .map((t) => ({ value: t.id, label: t.name }))}
          />
          <ClearFilters show={f.active} onClear={f.clear} />
          <Button
            isLoading={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await exportExcel(m, isAdmin)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? null : <Download />} Xuất Excel
          </Button>
          </>
        }
      />
      <Stats {...r} />
      <Ranking {...r} />
      <TeacherEval {...r} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <LateList {...r} />
        <Subs {...r} />
      </div>
      {isAdmin ? <StaffReport a={r.a} b={r.b} label={r.label} /> : null}
    </div>
  )
}
