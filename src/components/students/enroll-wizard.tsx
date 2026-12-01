/* Đăng ký học viên: một luồng 3 bước trong một ô trượt phải, thay cho đi qua Học viên → Lịch học → Học phí.
   1 Thông tin (hồ sơ + gói) · 2 Xếp lớp (lớp cùng môn còn chỗ) · 3 Học phí (phiếu "Đăng ký mới", thu ngay hoặc chỉ tạo phiếu báo).
   Mở từ Học viên (nút chính, ?them=1), Tiềm năng ("Chuyển thành học viên", điền sẵn từ khách) và Tìm nhanh.
   Xong thì mở luôn phiếu ở Học phí để in / gửi QR. */
import { useEffect, useMemo, useState, type FormEvent } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import { ArrowLeft, Banknote, Check, ChevronDown, Landmark, Receipt, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Badge, Subject } from "@/components/common"
import { FieldControl, type Field, type Values } from "@/components/form-dialog"
import { useCurrentMaker } from "@/components/fees/invoice-forms"
import { PersonAvatar } from "@/components/person-avatar"
import { PlatformIcon } from "@/components/platform-icon"
import { LEVELS, PAY_METHODS, SOURCES, SUBJECTS } from "@/lib/constants"
import { useMutations } from "@/lib/data"
import { TRIAL_SUBJECT, calcAmount, capacity, classFitsSubject, freeSlots, genCode, peopleOptions } from "@/lib/domain"
import { DAYS, DAYS_SHORT, byName, clean, money, today } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { ClassRow, Invoice, Lead, Student } from "@/lib/types"
import { cn } from "@/lib/utils"

const STEPS = ["Thông tin", "Xếp lớp", "Học phí"] as const
const dayOrder = (d: number) => (d + 6) % 7
const byTime = (a: ClassRow, b: ClassRow) => dayOrder(a.weekday) - dayOrder(b.weekday) || a.start_time.localeCompare(b.start_time)

/** Gói hay dùng nhất của môn (số buổi + học phí), lấy từ các học viên đang có, để điền sẵn. */
function suggestPackage(students: Student[], subject: string) {
  const counts = new Map<string, number>()
  for (const s of students) {
    if (s.subject !== subject || !(Number(s.package_fee) > 0)) continue
    const k = `${Number(s.package_sessions) || 0}|${Number(s.package_fee)}`
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  let best = ""
  let n = 0
  for (const [k, c] of counts) if (c > n) [best, n] = [k, c]
  if (!best) return null
  const [sessions, fee] = best.split("|").map(Number)
  return { sessions: sessions || 8, fee, n }
}

const leadSubject = (l?: Lead | null) => (l?.subject && SUBJECTS.includes(l.subject) && l.subject !== "Khác" ? l.subject : "Piano nhóm")

export function EnrollWizard({ open, onOpenChange, lead }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Bắt đầu từ khách tiềm năng: điền sẵn, xong thì đánh dấu khách đã thành học viên. */
  lead?: Lead | null
}) {
  const m = useM()
  const mut = useMutations()
  const navigate = useNavigate()
  const maker = useCurrentMaker()
  const [step, setStep] = useState(0)
  const [v, setV] = useState<Values>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [more, setMore] = useState(false)
  const [moreFee, setMoreFee] = useState(false)
  /** Gói còn tự điền theo môn tới khi người dùng tự sửa số buổi / học phí */
  const [pkgAuto, setPkgAuto] = useState(true)
  const [picked, setPicked] = useState<string[]>([])
  const [gv, setGv] = useState("")
  /** Lọc lớp theo môn (học trải nghiệm: chọn trong mọi lớp nhóm) */
  const [mon, setMon] = useState("")
  const [pay, setPay] = useState<"later" | "now">("later")
  const [method, setMethod] = useState(PAY_METHODS[0])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    const subject = leadSubject(lead)
    const sug = suggestPackage(m.students, subject)
    setV({
      name: lead?.name ?? "",
      phone: lead?.phone ?? "",
      parent: lead?.parent ?? "",
      subject,
      source: lead?.source ?? "",
      referrer: "",
      package_sessions: sug?.sessions ?? 8,
      package_fee: sug?.fee ?? 0,
      level: "Basics",
      reg_year: new Date().getFullYear(),
      code: "",
      opening_balance: 0,
      advisor: lead?.advisor || maker,
      discount_pct: 0,
      deduction: 0,
      note: "",
    })
    setStep(0)
    setErrors({})
    setMore(false)
    setMoreFee(false)
    setPkgAuto(true)
    setPicked([])
    setGv("")
    setMon("")
    setPay("later")
    setMethod(PAY_METHODS[0])
    setBusy(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const subject = String(v.subject ?? "")
  const sug = useMemo(() => suggestPackage(m.students, subject), [m.students, subject])
  const set = (k: string, x: unknown) => {
    setErrors((e) => (e[k] ? { ...e, [k]: "" } : e))
    if (k === "package_sessions" || k === "package_fee") setPkgAuto(false)
    /* Có người giới thiệu mà chưa chọn nguồn thì nguồn là "Giới thiệu" */
    if (k === "referrer" && clean(x) && !v.source) {
      setV((o) => ({ ...o, referrer: x, source: "Giới thiệu" }))
      return
    }
    if (k === "subject") {
      setPicked([])
      setGv("")
      setMon("")
      const s = suggestPackage(m.students, String(x))
      if (pkgAuto && s) {
        setV((o) => ({ ...o, subject: x, package_sessions: s.sessions, package_fee: s.fee }))
        return
      }
    }
    setV((o) => ({ ...o, [k]: x }))
  }

  /* ---- Bước 1 ---- */
  const infoFields: Field[] = [
    { key: "name", label: "Họ tên học viên", required: true },
    { key: "phone", label: "Số điện thoại", type: "tel", half: true },
    { key: "parent", label: "Phụ huynh", half: true, placeholder: "Nếu có" },
    { key: "source", label: "Nguồn", type: "select", half: true, allowEmpty: "Chưa rõ", options: (v.source && !SOURCES.includes(String(v.source)) ? [...SOURCES, String(v.source)] : SOURCES).map((x) => ({ value: x, label: x, icon: <PlatformIcon name={x} /> })) },
    { key: "referrer", label: "Người giới thiệu", half: true, placeholder: "Nếu có: tên HV, phụ huynh…" },
    { key: "subject", label: "Môn học", type: "select", required: true, half: true, options: SUBJECTS.map((x) => ({ value: x, label: x })), hint: subject === TRIAL_SUBJECT ? "Học trải nghiệm ghép vào lớp nhóm (Piano nhóm, Guitar nhóm…)" : undefined },
    { key: "level", label: "Trình độ", type: "select", half: true, options: LEVELS.map((x) => ({ value: x, label: x })) },
    { key: "package_sessions", label: "Gói: số buổi", type: "number", required: true, half: true },
    { key: "package_fee", label: "Học phí gói", type: "money", required: true, half: true },
  ]
  const infoMore: Field[] = [
    { key: "reg_year", label: "Năm đăng ký", type: "number", half: true },
    { key: "code", label: "Mã học viên", half: true, placeholder: "Tự tạo", hint: "Để trống thì tự tạo: chữ cái đầu tên - môn - năm" },
    { key: "opening_balance", label: "Số buổi tồn từ sổ cũ", type: "number", half: true, hint: "Thường để 0 với học viên mới" },
  ]

  /* ---- Bước 2 ---- */
  const trial = subject === TRIAL_SUBJECT
  const candidates = useMemo(
    () => m.classes.filter((c) => classFitsSubject(c, subject) && !c.is_makeup && (freeSlots(c) > 0 || picked.includes(c.id))).sort(byTime),
    [m.classes, subject, picked],
  )
  const teacherIds = [...new Set(candidates.map((c) => c.teacher_id).filter(Boolean))] as string[]
  const classSubjects = SUBJECTS.filter((x) => candidates.some((c) => c.subject === x))
  const shownClasses = candidates.filter((c) => (!gv || c.teacher_id === gv) && (!mon || c.subject === mon))
  const pickedClasses = picked.map((id) => m.cls(id)).filter(Boolean) as ClassRow[]

  /* ---- Bước 3 ---- */
  const sessions = Number(v.package_sessions) || 0
  const base = Number(v.package_fee) || 0
  const disc = Number(v.discount_pct) || 0
  const ded = Number(v.deduction) || 0
  const amount = calcAmount(base, disc, ded)
  const feeFields: Field[] = [
    { key: "advisor", label: "Người tư vấn, chốt", type: "select", allowEmpty: "Không có", options: peopleOptions(m, true, String(v.advisor ?? "")), hint: "Tính hoa hồng phiếu đăng ký mới cho người này" },
  ]
  const feeMore: Field[] = [
    { key: "discount_pct", label: "Giảm giá (%)", type: "number", half: true },
    { key: "deduction", label: "Giảm trừ", type: "money", half: true },
    { key: "note", label: "Ghi chú trên phiếu" },
  ]

  const renderField = (f: Field) => {
    const id = `ew-${f.key}`
    return (
      <div key={f.key} className={cn("flex min-w-0 flex-col gap-1.5", !f.half && "sm:col-span-2")}>
        <Label htmlFor={id} className="text-sm font-medium">
          {f.label}
          {f.required ? <span className="text-[var(--error-text)]"> *</span> : null}
        </Label>
        <FieldControl f={f} id={id} value={v[f.key]} set={(x) => set(f.key, x)} />
        {errors[f.key] ? <p className="text-xs text-[var(--error-text)]">{errors[f.key]}</p> : f.hint ? <p className="text-xs text-pretty text-muted">{f.hint}</p> : null}
      </div>
    )
  }
  const moreToggle = (on: boolean, setOn: (x: boolean) => void, n: number) => (
    <div className="sm:col-span-2">
      <button type="button" onClick={() => setOn(!on)} aria-expanded={on} className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-primary hover:underline">
        <ChevronDown className={cn("size-4 transition-transform duration-200", !on && "-rotate-90")} aria-hidden />
        {on ? "Ẩn chi tiết" : `Thêm chi tiết (${n})`}
      </button>
    </div>
  )

  const validateInfo = () => {
    const e: Record<string, string> = {}
    if (!clean(v.name)) e.name = "Nhập họ tên học viên"
    if (!subject) e.subject = "Chọn môn học"
    if (!(Number(v.package_sessions) > 0)) e.package_sessions = "Nhập số buổi của gói"
    if (!(Number(v.package_fee) > 0)) e.package_fee = "Nhập học phí gói"
    setErrors(e)
    return !Object.keys(e).length
  }

  const finish = async () => {
    setBusy(true)
    try {
      const sid = crypto.randomUUID()
      const name = clean(v.name)
      const regYear = Number(v.reg_year) || null
      const manual = clean(v.code)
      const code = manual || genCode({ id: sid, name, subject, reg_year: regYear }, m.db.students)
      await mut.save("students", {
        id: sid,
        name,
        phone: clean(v.phone),
        parent: clean(v.parent),
        subject,
        level: String(v.level || "Basics"),
        package_sessions: sessions,
        package_fee: base,
        opening_balance: Number(v.opening_balance) || 0,
        reg_year: regYear,
        code,
        code_manual: !!manual,
        lead_id: lead?.id ?? null,
        source: String(v.source ?? ""),
        referrer: clean(v.referrer),
        meta: {},
      })
      const full: string[] = []
      for (const id of picked) {
        const c = m.cls(id)
        if (!c || c.student_ids.includes(sid)) continue
        if (c.student_ids.length >= capacity(c)) {
          full.push(`${DAYS_SHORT[c.weekday]} ${c.start_time}`)
          continue
        }
        await mut.patch("classes", c.id, { student_ids: [...c.student_ids, sid] })
      }
      const paid = pay === "now"
      const inv = await mut.save("invoices", {
        student_id: sid,
        issue_date: today(),
        kind: "new",
        sessions,
        base_fee: base,
        discount_pct: disc,
        deduction: ded,
        amount,
        paid,
        paid_date: paid ? today() : null,
        method: paid ? method : "",
        collector: paid ? maker : "",
        maker,
        advisor: String(v.advisor ?? ""),
        note: clean(v.note),
        meta: {},
      } as Record<string, unknown>)
      if (lead) await mut.patch("leads", lead.id, { status: "Thành công", converted: true, converted_date: lead.converted_date ?? today() })
      toast.success(`Đã đăng ký ${name} · mã ${code}${paid ? ` · đã thu ${money(amount)}` : ""}`)
      if (full.length) toast.warning(`Lớp ${full.join(", ")} vừa đầy, chưa xếp vào. Xếp lại ở Lịch học.`)
      onOpenChange(false)
      navigate(`/hoc-phi?phieu=${(inv as unknown as Invoice).id}`)
    } catch {
      /* lỗi đã báo bằng toast; giữ nguyên ô để sửa và thử lại */
      setBusy(false)
    }
  }

  const next = (e?: FormEvent) => {
    e?.preventDefault()
    if (busy) return
    if (step === 0) {
      if (validateInfo()) setStep(1)
    } else if (step === 1) setStep(2)
    else void finish()
  }

  const toggle = (id: string, on: boolean) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)))

  return (
    <Sheet open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <SheetContent side="right" className="gap-0 bg-surface p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <form onSubmit={next} className="flex h-full min-h-0 flex-col" noValidate>
          <SheetHeader className="gap-3 border-b border-border px-5 pt-5 pb-4">
            <div className="pr-8">
              <SheetTitle className="text-lg font-semibold">Đăng ký học viên</SheetTitle>
              <SheetDescription className="text-sm text-muted">
                {lead ? `Từ khách tiềm năng ${lead.name}. ` : ""}Hồ sơ, xếp lớp và phiếu học phí trong một lần.
              </SheetDescription>
            </div>
            <ol className="flex items-center gap-2" aria-label="Các bước">
              {STEPS.map((t, i) => (
                <li key={t} className={cn("flex items-center gap-2", i < STEPS.length - 1 && "flex-1")}>
                  <button
                    type="button"
                    disabled={i >= step || busy}
                    onClick={() => setStep(i)}
                    aria-current={i === step ? "step" : undefined}
                    className="flex items-center gap-2 rounded-lg text-sm enabled:cursor-pointer enabled:hover:underline"
                  >
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                        i < step ? "bg-[var(--success-bg)] text-[var(--success)]" : i === step ? "bg-primary text-primary-foreground" : "bg-secondary text-muted",
                      )}
                    >
                      {i < step ? <Check className="size-3.5" aria-hidden /> : i + 1}
                    </span>
                    <span className={cn("whitespace-nowrap", i === step ? "font-medium text-foreground" : "hidden text-muted sm:inline")}>{t}</span>
                  </button>
                  {i < STEPS.length - 1 ? <span className="h-px min-w-3 flex-1 bg-border" aria-hidden /> : null}
                </li>
              ))}
            </ol>
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {step === 0 ? (
              <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
                {infoFields.map(renderField)}
                {sug && pkgAuto && Number(v.package_fee) === sug.fee ? (
                  <p className="-mt-2 text-xs text-muted sm:col-span-2">
                    Điền sẵn theo gói hay dùng của {subject}: {sug.sessions} buổi · {money(sug.fee)}
                  </p>
                ) : null}
                {moreToggle(more, setMore, infoMore.length)}
                {more ? infoMore.map(renderField) : null}
              </div>
            ) : step === 1 ? (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={cn("min-w-0 text-sm text-pretty text-muted", classSubjects.length > 1 ? "w-full" : "flex-1")}>
                    {trial ? (
                      <>Học trải nghiệm ghép vào lớp nhóm còn chỗ, chọn một hoặc nhiều buổi mỗi tuần.</>
                    ) : (
                      <>
                        Lớp <Subject name={subject} className="font-medium text-foreground" /> còn chỗ, chọn một hoặc nhiều buổi mỗi tuần.
                      </>
                    )}
                  </p>
                  {classSubjects.length > 1 ? (
                    <Select value={mon || "__all"} onValueChange={(x) => setMon(x === "__all" ? "" : x)}>
                      <SelectTrigger className="w-full sm:w-44" aria-label="Lọc lớp theo môn">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__all">Mọi lớp nhóm</SelectItem>
                        {classSubjects.map((x) => (
                          <SelectItem key={x} value={x}>
                            {x}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                  {teacherIds.length > 1 ? (
                    <Select value={gv || "__all"} onValueChange={(x) => setGv(x === "__all" ? "" : x)}>
                      <SelectTrigger className="w-full sm:w-44" aria-label="Lọc lớp theo giáo viên">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__all">Mọi giáo viên</SelectItem>
                        {teacherIds
                          .map((id) => m.teacher(id))
                          .filter((t) => !!t)
                          .sort(byName)
                          .map((t) => (
                            <SelectItem key={t!.id} value={t!.id}>
                              {t!.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                </div>
                {shownClasses.length ? (
                  <ul className="flex flex-col gap-2">
                    {shownClasses.map((c) => {
                      const on = picked.includes(c.id)
                      const t = m.teacher(c.teacher_id)
                      const free = freeSlots(c)
                      return (
                        <li key={c.id}>
                          <label
                            className={cn(
                              "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                              on ? "border-primary/40 bg-primary-light" : "border-border-strong bg-surface hover:bg-item-hover",
                            )}
                          >
                            <Checkbox checked={on} onCheckedChange={(x) => toggle(c.id, x === true)} aria-label={`${DAYS[c.weekday]} ${c.start_time}`} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2">
                                <span className="min-w-0 flex-1 text-sm font-medium text-pretty tabular-nums">
                                  {DAYS[c.weekday]} · {c.start_time}–{c.end_time}
                                  {trial ? (
                                    <>
                                      {" · "}
                                      <Subject name={c.subject} className="font-normal" />
                                    </>
                                  ) : null}
                                </span>
                                {free > 0 ? (
                                  <Badge tone="success" className="shrink-0">
                                    còn {free} chỗ
                                  </Badge>
                                ) : (
                                  <span className="shrink-0 text-xs text-muted">đầy</span>
                                )}
                              </span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                                {t ? (
                                  <span className="inline-flex items-center gap-1.5 text-foreground/80">
                                    <PersonAvatar name={t.name} seed={t.id} size={20} />
                                    {t.name}
                                  </span>
                                ) : (
                                  <span>Chưa có GV</span>
                                )}
                                {c.room ? <span>· Phòng {c.room}</span> : null}
                                <span className="tabular-nums">
                                  · {c.student_ids.length}/{capacity(c)} học viên
                                </span>
                                {c.level ? <span>· {c.level}</span> : null}
                              </span>
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-sm text-pretty text-muted">
                    Chưa có lớp {trial ? "nhóm" : subject} nào còn chỗ{gv || mon ? " khớp bộ lọc" : ""}. Bấm tiếp để xếp lớp sau ở Lịch học.
                  </p>
                )}
                <p className="text-sm text-muted">
                  {picked.length ? (
                    <>
                      Đã chọn <span className="font-medium text-foreground">{picked.length}</span> buổi mỗi tuần:{" "}
                      {pickedClasses
                        .slice()
                        .sort(byTime)
                        .map((c) => `${DAYS_SHORT[c.weekday]} ${c.start_time}`)
                        .join(", ")}
                    </>
                  ) : (
                    "Chưa chọn lớp nào: có thể xếp lớp sau ở Lịch học."
                  )}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="rounded-xl border border-border bg-table-head px-4 py-3 text-sm">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold">{clean(v.name) || "—"}</span>
                    <Subject name={subject} className="text-muted" />
                  </p>
                  <p className="mt-1 text-muted">
                    Lớp:{" "}
                    <span className="text-foreground">
                      {pickedClasses.length
                        ? pickedClasses
                            .slice()
                            .sort(byTime)
                            .map((c) => `${DAYS_SHORT[c.weekday]} ${c.start_time}`)
                            .join(", ")
                        : "xếp sau"}
                    </span>
                  </p>
                  <p className="mt-1 text-muted">
                    Phiếu Đăng ký mới: <span className="text-foreground tabular-nums">{sessions} buổi · {money(base)}</span>
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
                  {feeFields.map(renderField)}
                  {moreToggle(moreFee, setMoreFee, feeMore.length)}
                  {moreFee ? feeMore.map(renderField) : null}
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
                  <span className="text-sm text-muted">Cần thu</span>
                  <span className="text-xl font-semibold tabular-nums">{money(amount)}</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Thu tiền">
                  {(
                    [
                      { v: "later", title: "Chỉ tạo phiếu báo", desc: "In hoặc gửi QR cho phụ huynh, thu tiền sau", icon: Receipt },
                      { v: "now", title: "Thu tiền ngay", desc: `Hôm nay · người thu: ${maker}`, icon: Wallet },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.v}
                      type="button"
                      role="radio"
                      aria-checked={pay === o.v}
                      onClick={() => setPay(o.v)}
                      className={cn(
                        "relative flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 pr-9 text-left transition-colors",
                        pay === o.v ? "border-primary bg-primary-light ring-1 ring-primary" : "border-border-strong bg-surface hover:bg-item-hover",
                      )}
                    >
                      <o.icon className={cn("mt-0.5 size-5 shrink-0", pay === o.v ? "text-primary" : "text-muted")} aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{o.title}</span>
                        <span className="block text-xs text-pretty text-muted">{o.desc}</span>
                      </span>
                      {pay === o.v ? (
                        <span className="absolute top-2.5 right-2.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="size-3.5" aria-hidden />
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
                {pay === "now" ? (
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Hình thức thu">
                    {PAY_METHODS.map((x) => (
                      <button
                        key={x}
                        type="button"
                        role="radio"
                        aria-checked={method === x}
                        onClick={() => setMethod(x)}
                        className={cn(
                          "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm transition-colors",
                          method === x ? "border-primary bg-primary-light font-medium text-primary ring-1 ring-primary" : "border-border-strong bg-surface hover:bg-item-hover",
                        )}
                      >
                        {x === "Tiền mặt" ? <Banknote className="size-4" aria-hidden /> : <Landmark className="size-4" aria-hidden />}
                        {x}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-border px-5 py-4">
            {step > 0 ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => setStep(step - 1)}>
                <ArrowLeft /> Quay lại
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Huỷ
              </Button>
            )}
            <Button type="submit" variant="default" className="ml-auto" isLoading={busy}>
              {step === 0 ? "Tiếp: Xếp lớp" : step === 1 ? (picked.length ? `Tiếp: Học phí (${picked.length} lớp)` : "Xếp lớp sau, tiếp") : "Hoàn tất đăng ký"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
