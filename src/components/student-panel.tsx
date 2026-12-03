/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Hồ sơ học viên: panel trượt phải, mở từ bất kỳ đâu bằng <StudentLink id> hoặc useStudentPanel().open(id).
   Gom mọi thứ về một học viên vào một chỗ: gói, buổi còn lại, lịch học, điểm danh gần đây, học phí. */
import { createContext, useContext, useState, type ReactNode } from "react"
import { useNavigate } from "react-router"
import { CalendarClock, ListChecks, Pencil, Phone, Printer, Receipt } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Badge, Subject } from "@/components/common"
import { useMakeRenew } from "@/components/fees/invoice-forms"
import { CourseReportDialog } from "@/components/students/course-report"
import { StatusDialog, StudentStatusBadge } from "@/components/students/status"
import { useAuth } from "@/lib/auth"
import { TRIAL_SUBJECT, invoiceKind, live, sessionTeacherId, sourceOf } from "@/lib/domain"
import { DAYS, money, phoneFmt, today, vd, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { cn } from "@/lib/utils"
import { InvoiceStatus, MarkBadge, isLow } from "@/components/status-badges"
import { PersonAvatar } from "@/components/person-avatar"
import { PlatformLabel } from "@/components/platform-icon"

const Ctx = createContext<{ open: (id: string) => void } | null>(null)

export function useStudentPanel() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useStudentPanel ngoài StudentPanelProvider")
  return v
}

/** Nhãn cạnh tên khi học viên học trải nghiệm ghép vào lớp nhóm, để biết ai là HV trải nghiệm trong lớp. */
export function TrialTag({ id }: { id: string }) {
  const m = useM()
  if (m.student(id)?.subject !== TRIAL_SUBJECT) return null
  return (
    <Badge tone="primary" className="ml-1.5 h-5 px-1.5 align-middle text-[11px]">
      Trải nghiệm
    </Badge>
  )
}

/** Tên học viên bấm được → mở hồ sơ. Dùng thay cho chữ tên trơn ở mọi bảng, danh sách. */
export function StudentLink({ id, name, className, avatar }: { id: string; name?: string; className?: string; /** Cỡ avatar (px); bỏ trống = chỉ tên */ avatar?: number }) {
  const { open } = useStudentPanel()
  const { canSee } = useAuth()
  const m = useM()
  const label = name ?? m.student(id)?.name ?? "—"
  if (!canSee("/hoc-vien")) {
    if (avatar)
      return (
        <span className={cn("-my-1 inline-flex max-w-full min-w-0 items-center gap-2 py-1 text-left font-medium", className)}>
          <PersonAvatar name={label} seed={id} size={avatar} />
          <span className="min-w-0 truncate">{label}</span>
        </span>
      )
    return <span className={cn("font-medium", className)}>{label}</span>
  }
  const onClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    open(id)
  }
  if (avatar)
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn("group/sl -my-1 inline-flex max-w-full min-w-0 cursor-pointer items-center gap-2 py-1 text-left font-medium", className)}
        title={`Xem hồ sơ ${label}`}
      >
        <PersonAvatar name={label} seed={id} size={avatar} />
        <span className="min-w-0 truncate decoration-foreground/30 underline-offset-4 group-hover/sl:underline">{label}</span>
      </button>
    )
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("-my-1 max-w-full cursor-pointer truncate py-1 text-left font-medium decoration-foreground/30 underline-offset-4 hover:underline", className)}
      title={`Xem hồ sơ ${label}`}
    >
      {label}
    </button>
  )
}

/** Avatar chồng nhau cho một nhóm học viên (tối đa 4), như danh sách học viên của một lớp. */
export function AvatarStack({ ids, size = 24, max = 4 }: { ids: string[]; size?: number; max?: number }) {
  const m = useM()
  const shown = ids.slice(0, max)
  if (!shown.length) return null
  return (
    <span className="flex shrink-0 -space-x-2" aria-hidden>
      {shown.map((id) => (
        <PersonAvatar key={id} name={m.student(id)?.name ?? id} seed={id} size={size} ring={false} className="ring-2 ring-surface" />
      ))}
      {ids.length > max ? (
        <span className="flex items-center justify-center rounded-full bg-secondary text-[11px] font-medium text-muted ring-2 ring-surface" style={{ width: size, height: size }}>
          +{ids.length - max}
        </span>
      ) : null}
    </span>
  )
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-t border-border px-5 py-4">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Profile({ id, onClose }: { id: string; onClose: () => void }) {
  const m = useM()
  const navigate = useNavigate()
  const makeRenew = useMakeRenew()
  const [busy, setBusy] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const s = m.student(id)
  if (!s) return <p className="p-5 text-sm text-muted">Không tìm thấy học viên.</p>
  const rem = m.remaining.get(s.id) ?? 0
  const classes = (m.classesByStudent.get(s.id) ?? [])
    .slice()
    .sort(
      (a, b) =>
        Number(a.is_makeup) - Number(b.is_makeup) ||
        (a.is_makeup ? (a.makeup_date ?? "").localeCompare(b.makeup_date ?? "") : ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7)) ||
        a.start_time.localeCompare(b.start_time),
    )
  const regularCount = classes.filter((c) => !c.is_makeup).length
  const marks = m.db.marks.filter((x) => x.student_id === s.id).sort((a, b) => b.session_date.localeCompare(a.session_date))
  const invoices = live(m.db.invoices).filter((i) => i.student_id === s.id).sort((a, b) => b.issue_date.localeCompare(a.issue_date))
  const unpaid = invoices.filter((i) => !i.paid)
  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  return (
    <>
      <SheetHeader className="gap-1 px-5 pt-5 pb-4">
        <div className="flex items-center gap-3 pr-8">
          <PersonAvatar name={s.name} seed={s.id} size={56} className="ring-4 ring-gold/15" />
          <div className="min-w-0">
            <SheetTitle className="text-lg font-semibold text-balance">{s.name}</SheetTitle>
            <SheetDescription asChild>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                <Subject name={s.subject} className="text-foreground" />
                <span>· {s.level}</span>
                {s.code ? <span>· Mã {s.code}</span> : null}
              </div>
            </SheetDescription>
          </div>
        </div>
        {s.status ? (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <StudentStatusBadge s={s} />
            {s.status_note ? <span className="text-muted">{s.status_note}</span> : null}
          </div>
        ) : null}
      </SheetHeader>

      <div className="grid grid-cols-2 gap-3 px-5 pb-4">
        <div className="rounded-xl border border-border p-3">
          <p className="text-xs text-muted">Còn lại</p>
          <p className={cn("text-2xl font-semibold tabular-nums", isLow(rem) && "text-[var(--error-strong)]")}>{rem} buổi</p>
        </div>
        <div className="rounded-xl border border-border p-3">
          <p className="text-xs text-muted">Gói học</p>
          <p className="text-sm font-medium tabular-nums">{s.package_sessions} buổi</p>
          <p className="text-sm text-muted tabular-nums">{money(s.package_fee)}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 px-5 pb-4">
        {unpaid.length ? (
          <Button variant="default" onClick={() => go(`/hoc-phi?phieu=${unpaid[0].id}`)}>
            <Printer /> Mở phiếu chờ thu
          </Button>
        ) : (
          <Button
            variant="default"
            isLoading={busy}
            onClick={async () => {
              setBusy(true)
              try {
                const inv = await makeRenew(s.id)
                if (inv) go(`/hoc-phi?phieu=${(inv as { id: string }).id}`)
              } finally {
                setBusy(false)
              }
            }}
          >
            <Receipt /> Tạo phiếu báo
          </Button>
        )}
        <Button onClick={() => setReportOpen(true)}>
          <ListChecks /> Thống kê buổi học
        </Button>
        <Button onClick={() => setStatusOpen(true)}>
          <CalendarClock /> Đổi trạng thái
        </Button>
        <Button onClick={() => go(`/hoc-vien?sua=${s.id}`)}>
          <Pencil /> Sửa thông tin
        </Button>
      </div>
      <StatusDialog open={statusOpen} onOpenChange={setStatusOpen} student={s} />
      <CourseReportDialog open={reportOpen} onOpenChange={setReportOpen} studentId={s.id} />

      <Section title="Liên hệ">
        <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 text-sm">
          <dt className="text-muted">SĐT</dt>
          <dd className="flex items-center gap-2">
            {s.phone ? (
              <>
                <span>{phoneFmt(s.phone)}</span>
                <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className="-my-1 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-primary hover:bg-primary-light">
                  <Phone className="size-3.5" aria-hidden /> Gọi
                </a>
              </>
            ) : (
              <span className="text-muted">—</span>
            )}
          </dd>
          <dt className="text-muted">Phụ huynh</dt>
          <dd>{s.parent || <span className="text-muted">—</span>}</dd>
          <dt className="text-muted">Nguồn</dt>
          <dd>{sourceOf(m, s) ? <PlatformLabel name={sourceOf(m, s)} /> : <span className="text-muted">—</span>}</dd>
          {s.referrer ? (
            <>
              <dt className="text-muted">Người giới thiệu</dt>
              <dd className="text-pretty">{s.referrer}</dd>
            </>
          ) : null}
          <dt className="text-muted">Năm đăng ký</dt>
          <dd>{s.reg_year || <span className="text-muted">—</span>}</dd>
        </dl>
      </Section>

      <Section title="Lịch học" aside={<span className="text-xs text-muted">{regularCount} buổi/tuần</span>}>
        {classes.length ? (
          <ul className="flex flex-col gap-2">
            {classes.map((c) => {
              const others = c.student_ids.filter((x) => x !== s.id).map((x) => m.student(x)?.name).filter(Boolean)
              return (
                <li key={c.id} className="flex items-start gap-3 text-sm">
                  <span className="w-24 shrink-0 tabular-nums">
                    <span className="font-medium">{c.is_makeup && c.makeup_date ? `Bù ${vdShort(c.makeup_date)}` : DAYS[c.weekday]}</span>
                    <span className="block text-xs text-muted">
                      {c.start_time}–{c.end_time}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <Subject name={c.subject} />
                    <span className="block truncate text-xs text-muted">
                      {[m.teacher(sessionTeacherId(m, today(), c))?.name, c.room, others.length ? `cùng ${others.join(", ")}` : ""].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">Chưa xếp lớp nào.</p>
        )}
      </Section>

      <Section title="Điểm danh gần đây" aside={<span className="text-xs text-muted">{marks.length} lượt</span>}>
        {marks.length ? (
          <ul className="flex flex-col gap-1.5">
            {marks.slice(0, 10).map((x) => (
              <li key={`${x.session_date}-${x.class_id}`} className="flex items-center gap-3 text-sm">
                <span className="w-24 shrink-0 text-muted tabular-nums">{vd(x.session_date)}</span>
                <span className="min-w-0 flex-1 truncate">{m.cls(x.class_id)?.subject ?? "—"}</span>
                <MarkBadge st={x.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Chưa có lượt điểm danh nào trên app mới.</p>
        )}
      </Section>

      <Section title="Học phí" aside={<span className="text-xs text-muted">{invoices.length} phiếu</span>}>
        {invoices.length ? (
          <ul className="flex flex-col gap-1.5">
            {invoices.slice(0, 8).map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => go(`/hoc-phi?phieu=${i.id}`)} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-item-hover">
                  <span className="w-24 shrink-0 text-muted tabular-nums">{vd(i.issue_date)}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {invoiceKind(i)} · {i.sessions} buổi
                  </span>
                  <span className="tabular-nums">{money(i.amount)}</span>
                  <InvoiceStatus i={i} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Chưa có phiếu học phí nào.</p>
        )}
      </Section>
    </>
  )
}

export function StudentPanelProvider({ children }: { children: ReactNode }) {
  const { canSee } = useAuth()
  const [id, setId] = useState<string | null>(null)
  const open = (sid: string) => {
    if (canSee("/hoc-vien")) setId(sid)
  }
  return (
    <Ctx.Provider value={{ open }}>
      {children}
      <Sheet open={!!id} onOpenChange={(v) => !v && setId(null)}>
        <SheetContent side="right" className="gap-0 overflow-y-auto bg-surface p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          {id ? <Profile id={id} onClose={() => setId(null)} /> : null}
        </SheetContent>
      </Sheet>
    </Ctx.Provider>
  )
}
