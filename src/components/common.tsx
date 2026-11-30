/* Khối dùng chung cho mọi trang — ráp theo mẫu của skill ui-ux, đừng nặn biến thể riêng ở từng trang. */
import { useState, type ReactNode } from "react"
import { ChevronLeft, ChevronRight, Search, X, type LucideIcon } from "lucide-react"
import { vi } from "date-fns/locale"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { subjectDot } from "@/lib/constants"
import { DAYS, ds, parseDate, shiftDate, shiftMonth, today, vMonth, vd } from "@/lib/format"
import { cn } from "@/lib/utils"

/* ---------- Card (Flat: viền tóc, không bóng) ---------- */
export function Card({ className, children, ...p }: React.ComponentProps<"section">) {
  return (
    <section className={cn("rounded-xl border border-border bg-surface", className)} {...p}>
      {children}
    </section>
  )
}
export function CardHeader({ title, description, actions, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start gap-x-4 gap-y-2 px-4 pt-4 sm:px-5", className)}>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-semibold text-balance">{title}</h2>
        {description ? <p className="mt-0.5 max-w-[65ch] text-sm text-pretty text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/* ---------- Ô số liệu ---------- */
export function StatCard({ label, value, sub, icon: Icon, tone, onClick, active }: {
  label: string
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
        "flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-surface p-4 text-left",
        onClick && "cursor-pointer transition-colors hover:border-border-strong",
        active && "border-primary/40 bg-primary-light",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm text-muted">{label}</span>
        {Icon ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background text-foreground/70">
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <span className={cn("text-2xl font-semibold tabular-nums", toneCls)}>{value}</span>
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
  primary: "bg-primary-light text-primary",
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
      <span className="truncate">{name || "—"}</span>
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
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      {Icon ? (
        <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-background text-muted">
          <Icon className="size-5" aria-hidden />
        </span>
      ) : null}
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
export function DateNav({ value, onChange, step = 1, label, todayLabel = "Hôm nay" }: {
  value: string
  onChange: (v: string) => void
  step?: number
  label: ReactNode
  todayLabel?: string
}) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Button variant="ghost" size="icon" onClick={() => onChange(shiftDate(value, -step))} aria-label="Trước">
        <ChevronLeft />
      </Button>
      <Button variant="outline" onClick={() => onChange(today())}>
        {todayLabel}
      </Button>
      <Button variant="ghost" size="icon" onClick={() => onChange(shiftDate(value, step))} aria-label="Sau">
        <ChevronRight />
      </Button>
      <span className="ml-2 min-w-0 truncate text-sm font-medium">{label}</span>
    </div>
  )
}
export function MonthNav({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon" onClick={() => onChange(shiftMonth(value, -1))} aria-label="Tháng trước">
        <ChevronLeft />
      </Button>
      <span className="min-w-32 text-center text-sm font-medium tabular-nums">{vMonth(value)}</span>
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
        "h-10 border-b border-border bg-surface px-3 text-left text-xs font-medium whitespace-nowrap text-muted first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5",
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
