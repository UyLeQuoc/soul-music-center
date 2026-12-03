/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Khối dùng chung cho mọi trang — ráp theo mẫu của skill ui-ux, đừng nặn biến thể riêng ở từng trang. */
import { useEffect, useState, type ReactNode } from "react"
import { CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight, Search, Undo2, X, type LucideIcon } from "lucide-react"
import { vi } from "date-fns/locale"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import CountUp from "@/components/CountUp"
import { avatarUri } from "@/components/person-avatar"
import { subjectDot } from "@/lib/constants"
import { DAYS, ds, parseDate, shiftDate, shiftMonth, today, vMonth, vd } from "@/lib/format"
import { cn } from "@/lib/utils"

/* ---------- Card (Flat: viền tóc, không bóng) ---------- */
export function Card({ className, children, ...p }: React.ComponentProps<"section">) {
  return (
    <section className={cn("rounded-xl border border-border bg-surface shadow-card", className)} {...p}>
      {children}
    </section>
  )
}
export function CardHeader({ title, description, actions, className, icon: Icon }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string; icon?: LucideIcon }) {
  return (
    <div className={cn("flex flex-wrap items-start gap-x-4 gap-y-2 px-4 pt-4 sm:px-5", className)}>
      {Icon ? (
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-gold/20 text-[#6b4e0f]">
          <Icon className="size-[18px]" aria-hidden />
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-semibold text-balance">{title}</h2>
        {description ? <p className="mt-0.5 max-w-[65ch] text-sm text-pretty text-muted">{description}</p> : null}
      </div>
      {/* Điện thoại: nút xuống hàng riêng, chia đều bề ngang — không tràn khung */}
      {actions ? <div className="flex max-w-full flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>*]:flex-1 sm:shrink-0">{actions}</div> : null}
    </div>
  )
}

/* ---------- Ô số liệu ---------- */
/** Số chạy khi vừa hiện (React Bits CountUp). Số tiền: thêm " đ", phân cách nghìn bằng dấu chấm. */
export function AnimatedNumber({ value, money: isMoney }: { value: number; money?: boolean }) {
  return <CountUp to={Math.round(value)} separator="." duration={0.9} suffix={isMoney ? " đ" : ""} trigger="load" />
}

export function StatCard({ label, value, sub, icon: Icon, tone, onClick, active }: {
  label: string
  /** Số trơn thì tự chạy số; chuỗi / node thì hiện nguyên. */
  value: ReactNode
  sub?: ReactNode
  icon?: LucideIcon
  tone?: "success" | "warning" | "danger"
  onClick?: () => void
  active?: boolean
}) {
  const toneCls = tone === "success" ? "text-[var(--success)]" : tone === "warning" ? "text-[var(--warning)]" : tone === "danger" ? "text-[var(--error-strong)]" : ""
  const Comp = onClick ? "button" : "div"
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={onClick ? !!active : undefined}
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-surface p-4 text-left shadow-card",
        onClick && "cursor-pointer transition-colors hover:border-border-strong",
        active && "border-primary/40 bg-primary-light",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm text-muted">{label}</span>
        {Icon ? (
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg",
              tone === "success" ? "bg-[var(--success-bg)] text-[var(--success)]" : tone === "warning" ? "bg-[var(--warning-bg)] text-[var(--warning)]" : tone === "danger" ? "bg-[var(--error-bg)] text-[var(--error-strong)]" : "bg-gold/20 text-[#6b4e0f]",
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <span className={cn("text-2xl font-semibold tabular-nums", toneCls)}>{typeof value === "number" ? <AnimatedNumber value={value} /> : value}</span>
      {sub ? <span className="text-xs text-pretty text-muted">{sub}</span> : null}
    </Comp>
  )
}

/* ---------- Badge trạng thái (M7: nền nhạt + chữ đậm cùng sắc) ---------- */
type Tone = "success" | "warning" | "danger" | "neutral" | "primary"
const TONE: Record<Tone, string> = {
  success: "bg-[var(--success-bg)] text-[var(--success)]",
  warning: "bg-[var(--warning-bg)] text-[var(--warning)]",
  danger: "bg-[var(--error-bg)] text-[var(--error-strong)]",
  neutral: "bg-[var(--neutral-bg)] text-[var(--neutral)]",
  /* Vàng kim thương hiệu: nhấn mà không bị đọc nhầm thành lỗi (đỏ) */
  primary: "bg-gold/20 text-[#6b4e0f]",
}
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap", TONE[tone], className)}>
      {children}
    </span>
  )
}

/* ---------- Môn học: chấm màu theo nhạc cụ + tên ---------- */
export function Subject({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span className={cn("size-2 shrink-0 rounded-full", subjectDot(name))} aria-hidden />
      <span className="min-w-0 text-pretty">{name || "—"}</span>
    </span>
  )
}

export const Empty = () => <span className="text-muted">—</span>

/* ---------- Khối rỗng ---------- */
export function EmptyState({ icon: Icon, title, description, action, className }: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <span className="relative mb-4">
        <img src={avatarUri(title, { wave: true })} alt="" aria-hidden className="size-20 rounded-full bg-[#f6efe7] ring-4 ring-gold/15" draggable={false} />
        {Icon ? (
          <span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full bg-surface text-[#6b4e0f] shadow-card ring-1 ring-border">
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </span>
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-[45ch] text-sm text-pretty text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

/* ---------- Ô tìm: tìm không dấu ---------- */
export function SearchInput({ value, onChange, placeholder = "Tìm…", className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pr-9 pl-9" aria-label={placeholder} />
      {value ? (
        <button type="button" onClick={() => onChange("")} className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-item-hover hover:text-foreground" aria-label="Xoá tìm kiếm">
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}

/* ---------- Chọn ngày (lịch tiếng Việt, tuần bắt đầu Thứ 2) ---------- */
export function DatePicker({ value, onChange, placeholder = "Chọn ngày", className, allowClear, id }: {
  value: string | null | undefined
  onChange: (v: string | null) => void
  placeholder?: string
  className?: string
  allowClear?: boolean
  id?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          className={cn(
            "flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-strong bg-surface px-3 text-left text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus",
            !value && "text-muted",
            className,
          )}
        >
          <span className="truncate">{value ? `${DAYS[parseDate(value).getDay()]}, ${vd(value)}` : placeholder}</span>
          {allowClear && value ? (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Xoá ngày"
              onClick={(e) => {
                e.stopPropagation()
                onChange(null)
              }}
              className="flex size-6 items-center justify-center rounded-md text-muted hover:bg-item-hover hover:text-foreground"
            >
              <X className="size-3.5" />
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2" align="start">
        <Calendar
          mode="single"
          locale={vi}
          weekStartsOn={1}
          selected={value ? parseDate(value) : undefined}
          defaultMonth={value ? parseDate(value) : undefined}
          onSelect={(d) => {
            if (d) onChange(ds(d))
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/* ---------- Ô giờ: gõ "1730" hoặc "17:30" ---------- */
export function normalizeTime(v: string): string {
  const d = v.replace(/\D/g, "")
  if (!d) return ""
  const h = d.length <= 2 ? d : d.slice(0, d.length - 2)
  const m = d.length <= 2 ? "00" : d.slice(-2)
  const hh = Math.min(23, Number(h))
  const mm = Math.min(59, Number(m))
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
}
export function TimeInput({ value, onChange, className, id, placeholder = "17:30" }: { value: string; onChange: (v: string) => void; className?: string; id?: string; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <Input
      id={id}
      inputMode="numeric"
      placeholder={placeholder}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => {
        if (draft !== null) onChange(normalizeTime(draft))
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur()
      }}
      className={cn("tabular-nums", className)}
    />
  )
}

/* ---------- Điều hướng ngày / tuần / tháng: ‹ [Hôm nay] › ---------- */
const mondayOf = (d: string) => shiftDate(d, -((parseDate(d).getDay() + 6) % 7))

export function DateNav({ value, onChange, step = 1, label, todayLabel = "Hôm nay" }: {
  value: string
  onChange: (v: string) => void
  step?: number
  label?: ReactNode
  todayLabel?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Button variant="ghost" size="icon" onClick={() => onChange(shiftDate(value, -step))} aria-label="Trước">
        <ChevronLeft />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Chọn ngày"
            className="flex h-10 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-2.5 text-sm font-medium tabular-nums transition-colors hover:bg-item-hover max-sm:flex-1"
          >
            <CalendarDays className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 truncate">{label ?? dayTitle(value)}</span>
            <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-2" align="start">
          <Calendar
            mode="single"
            locale={vi}
            weekStartsOn={1}
            selected={parseDate(value)}
            defaultMonth={parseDate(value)}
            onSelect={(d) => {
              if (d) onChange(ds(d))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon" onClick={() => onChange(shiftDate(value, step))} aria-label="Sau">
        <ChevronRight />
      </Button>
      {/* "Hôm nay" chỉ hiện khi đang xem ngày khác */}
      {!(step >= 7 ? mondayOf(value) === mondayOf(today()) : value === today()) ? (
        <Button variant="outline" onClick={() => onChange(today())} aria-label={todayLabel}>
          <Undo2 />
          <span className="max-sm:sr-only">{todayLabel}</span>
        </Button>
      ) : null}
    </div>
  )
}

/* ---------- Chọn tháng: lưới 12 tháng, đổi năm bằng ‹ › ---------- */
export function MonthPicker({ value, onChange, children, align = "center" }: { value: string; onChange: (ym: string) => void; children: ReactNode; align?: "start" | "center" | "end" }) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(Number(value.slice(0, 4)))
  useEffect(() => {
    if (open) setYear(Number(value.slice(0, 4)))
  }, [open, value])
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-64 p-3" align={align}>
        <div className="mb-2 flex items-center justify-between">
          <Button variant="ghost" size="icon-sm" onClick={() => setYear(year - 1)} aria-label="Năm trước">
            <ChevronLeft />
          </Button>
          <span className="text-sm font-semibold tabular-nums">Năm {year}</span>
          <Button variant="ghost" size="icon-sm" onClick={() => setYear(year + 1)} aria-label="Năm sau">
            <ChevronRight />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {Array.from({ length: 12 }, (_, i) => {
            const ym = `${year}-${String(i + 1).padStart(2, "0")}`
            const on = ym === value
            const now = ym === today().slice(0, 7)
            return (
              <button
                key={ym}
                type="button"
                onClick={() => {
                  onChange(ym)
                  setOpen(false)
                }}
                className={cn(
                  "h-9 cursor-pointer rounded-lg text-sm tabular-nums transition-colors",
                  on ? "bg-primary font-medium text-primary-foreground" : "hover:bg-item-hover",
                  !on && now && "font-semibold text-primary",
                )}
              >
                Th {i + 1}
              </button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/* ---------- Chọn khoảng ngày: lịch hai tháng + khoảng hay dùng ---------- */
function useIsWide(px = 640) {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia(`(min-width: ${px}px)`).matches)
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${px}px)`)
    const on = () => setWide(mq.matches)
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [px])
  return wide
}
const monthStart = (d: string) => `${d.slice(0, 7)}-01`
const monthEnd = (d: string) => {
  const x = parseDate(monthStart(d))
  x.setMonth(x.getMonth() + 1)
  x.setDate(0)
  return ds(x)
}
export function rangePresets() {
  const t = today()
  const lastMonth = shiftMonth(t.slice(0, 7), -1)
  const q = Math.floor((Number(t.slice(5, 7)) - 1) / 3) * 3 + 1
  return [
    { label: "Hôm nay", from: t, to: t },
    { label: "7 ngày qua", from: shiftDate(t, -6), to: t },
    { label: "30 ngày qua", from: shiftDate(t, -29), to: t },
    { label: "Tháng này", from: monthStart(t), to: monthEnd(t) },
    { label: "Tháng trước", from: `${lastMonth}-01`, to: monthEnd(`${lastMonth}-01`) },
    { label: "Quý này", from: `${t.slice(0, 4)}-${String(q).padStart(2, "0")}-01`, to: monthEnd(`${t.slice(0, 4)}-${String(q + 2).padStart(2, "0")}-01`) },
    { label: "Năm nay", from: `${t.slice(0, 4)}-01-01`, to: `${t.slice(0, 4)}-12-31` },
  ]
}
export function DateRangePicker({ from, to, onChange, className, align = "start" }: {
  from: string
  to: string
  onChange: (from: string, to: string) => void
  className?: string
  align?: "start" | "center" | "end"
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<{ from?: Date; to?: Date } | undefined>()
  const wide = useIsWide()
  useEffect(() => {
    if (open) setDraft({ from: parseDate(from), to: parseDate(to) })
  }, [open, from, to])
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-10 min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-border-strong bg-surface px-3 text-left text-sm tabular-nums outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus",
            className,
          )}
        >
          <CalendarRange className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 truncate">
            {vd(from)} – {vd(to)}
          </span>
          <ChevronDown className="ml-auto size-3.5 shrink-0 text-muted" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto max-w-[calc(100vw-1rem)] p-0" align={align}>
        <div className="flex flex-col sm:flex-row">
          <div className="flex gap-1 overflow-x-auto border-b border-border p-2 scrollbar-clean sm:w-36 sm:flex-col sm:border-r sm:border-b-0">
            {rangePresets().map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => {
                  onChange(r.from, r.to)
                  setOpen(false)
                }}
                className={cn(
                  "h-8 shrink-0 cursor-pointer rounded-lg px-2.5 text-left text-sm whitespace-nowrap transition-colors hover:bg-item-hover",
                  r.from === from && r.to === to && "bg-primary-light font-medium text-primary",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="p-2">
            <Calendar
              mode="range"
              locale={vi}
              weekStartsOn={1}
              numberOfMonths={wide ? 2 : 1}
              defaultMonth={parseDate(from)}
              selected={draft as never}
              onSelect={(r: { from?: Date; to?: Date } | undefined) => {
                setDraft(r)
                if (r?.from && r.to && ds(r.from) !== ds(r.to)) {
                  onChange(ds(r.from), ds(r.to))
                  setOpen(false)
                }
              }}
            />
            <p className="px-2 pb-1 text-xs text-muted">Bấm ngày bắt đầu rồi ngày kết thúc. Một ngày: chọn ở "Hôm nay" hoặc bấm hai lần.</p>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function MonthNav({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon" onClick={() => onChange(shiftMonth(value, -1))} aria-label="Tháng trước">
        <ChevronLeft />
      </Button>
      <MonthPicker value={value} onChange={onChange}>
        <button type="button" aria-label="Chọn tháng" className="flex h-10 min-w-32 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium tabular-nums transition-colors hover:bg-item-hover">
          {vMonth(value)}
          <ChevronDown className="size-3.5 text-muted" aria-hidden />
        </button>
      </MonthPicker>
      <Button variant="ghost" size="icon" onClick={() => onChange(shiftMonth(value, 1))} aria-label="Tháng sau">
        <ChevronRight />
      </Button>
    </div>
  )
}

/* ---------- Hàng công cụ trên bảng ---------- */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center", className)}>{children}</div>
}

/* ---------- Bảng: khung + tiêu đề cột theo skill ---------- */
export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  )
}
export function Th({ children, className, align }: { children?: ReactNode; className?: string; align?: "right" | "center" }) {
  return (
    <th
      className={cn(
        "h-10 border-y border-border bg-table-head px-3 text-left text-xs font-medium whitespace-nowrap text-muted first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className,
      )}
    >
      {children}
    </th>
  )
}
export function Td({ children, className, align, ...p }: React.ComponentProps<"td"> & { align?: "right" | "center" }) {
  return (
    <td
      className={cn(
        "border-b border-border px-3 py-2.5 align-middle first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5",
        align === "right" && "text-right tabular-nums",
        align === "center" && "text-center",
        className,
      )}
      {...p}
    >
      {children}
    </td>
  )
}
export const Tr = ({ className, ...p }: React.ComponentProps<"tr">) => (
  <tr className={cn("transition-colors hover:bg-surface-hover [&:last-child>td]:border-b-0", className)} {...p} />
)

/** Nhãn ngày đẹp: "Thứ 2, 30/11/2026" */
export const dayTitle = (d: string) => `${DAYS[parseDate(d).getDay()]}, ${vd(d)}`
