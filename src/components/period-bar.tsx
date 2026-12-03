/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Chọn kỳ báo cáo (Ngày · Tuần · Tháng · Năm · Tùy chọn) — dùng chung cho Báo cáo, Tài chính, Marketing.
   Giữ trong URL (?ky=m&ngay=2026-11-30, tuỳ chọn: ?ky=c&tu=…&den=…) để chép link mở ra đúng kỳ.
   Bấm vào nhãn kỳ để nhảy nhanh: lịch (ngày, tuần), lưới tháng, danh sách năm. */
import { useState, type ReactNode } from "react"
import { useSearchParams } from "react-router"
import { vi } from "date-fns/locale"
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { DateRangePicker, MonthPicker } from "@/components/common"
import { Segmented } from "@/components/schedule/shared"
import { periodRange, shiftPeriod, type Period } from "@/lib/domain"
import { ds, parseDate, shiftDate, today, vd } from "@/lib/format"
import { cn } from "@/lib/utils"

export type PeriodMode = Period | "c"
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)
const daysBetween = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 864e5)

export function usePeriod(defaultPeriod: Period = "m") {
  const [params, setParams] = useSearchParams()
  const raw = params.get("ky") ?? ""
  const p = (["d", "w", "m", "y", "c"].includes(raw) ? raw : defaultPeriod) as PeriodMode
  const d = params.get("ngay") ?? today()
  const write = (patch: Record<string, string | null>) =>
    setParams(
      (x) => {
        for (const [k, v] of Object.entries(patch)) {
          if (v === null) x.delete(k)
          else x.set(k, v)
        }
        return x
      },
      { replace: true },
    )

  let a: string
  let b: string
  let label: string
  let prev: [string, string, string]
  if (p === "c") {
    const tu = params.get("tu")
    const den = params.get("den")
    a = isDate(tu) ? tu : shiftDate(today(), -29)
    b = isDate(den) && (!isDate(tu) || den >= tu) ? den : today()
    label = a === b ? `Ngày ${vd(a)}` : `${vd(a)} – ${vd(b)}`
    const len = daysBetween(a, b) + 1
    const pb = shiftDate(a, -1)
    const pa = shiftDate(a, -len)
    prev = [pa, pb, `${vd(pa)} – ${vd(pb)}`]
  } else {
    ;[a, b, label] = periodRange(p, d)
    prev = periodRange(p, shiftPeriod(p, d, -1))
  }

  return {
    p,
    d,
    a,
    b,
    label,
    /** Kỳ liền trước, cùng độ dài — dùng cho cột "Kỳ trước" */
    prev,
    /** Năm của cuối kỳ — dùng cho biểu đồ theo tháng */
    year: b.slice(0, 4),
    setPeriod: (np: PeriodMode) => {
      if (np === "c") write({ ky: "c", tu: a, den: b > today() && p !== "c" ? today() : b })
      else write({ ky: np, ngay: p === "c" ? b : d, tu: null, den: null })
    },
    setDate: (nd: string) => write({ ngay: nd }),
    setRange: (tu: string, den: string) => write({ ky: "c", tu, den }),
    shift: (n: number) => {
      if (p === "c") {
        const len = daysBetween(a, b) + 1
        write({ tu: shiftDate(a, n * len), den: shiftDate(b, n * len) })
      } else write({ ngay: shiftPeriod(p, d, n) })
    },
    reset: () => (p === "c" ? write({ ky: "m", ngay: today(), tu: null, den: null }) : write({ ngay: today() })),
  }
}

function JumpButton({ children, ...p }: { children: ReactNode } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...p}
      className={cn("flex h-10 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-2.5 text-sm font-medium tabular-nums transition-colors hover:bg-item-hover max-sm:flex-1", p.className)}
    >
      <CalendarDays className="size-4 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 truncate">{children}</span>
      <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden />
    </button>
  )
}

/** Nhãn kỳ: điện thoại bỏ chữ "Tuần" và năm đầu để không bị cắt. */
function JumpLabel({ period }: { period: ReturnType<typeof usePeriod> }) {
  if (period.p !== "w") return <>{period.label}</>
  return (
    <>
      <span className="sm:hidden">
        {vd(period.a).slice(0, 5)} – {vd(period.b)}
      </span>
      <span className="max-sm:hidden">{period.label}</span>
    </>
  )
}

function PeriodJump({ period }: { period: ReturnType<typeof usePeriod> }) {
  const [open, setOpen] = useState(false)
  if (period.p === "m")
    return (
      <MonthPicker value={period.d.slice(0, 7)} onChange={(ym) => period.setDate(`${ym}-01`)} align="start">
        <JumpButton aria-label="Chọn tháng">
          <JumpLabel period={period} />
        </JumpButton>
      </MonthPicker>
    )
  if (period.p === "y") {
    const y = Number(period.d.slice(0, 4))
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <JumpButton aria-label="Chọn năm">
            <JumpLabel period={period} />
          </JumpButton>
        </PopoverTrigger>
        <PopoverContent className="w-56 p-2" align="start">
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 9 }, (_, i) => y - 4 + i).map((yy) => (
              <button
                key={yy}
                type="button"
                onClick={() => {
                  period.setDate(`${yy}${period.d.slice(4)}`)
                  setOpen(false)
                }}
                className={cn("h-9 cursor-pointer rounded-lg text-sm tabular-nums hover:bg-item-hover", yy === y && "bg-primary font-medium text-primary-foreground hover:bg-primary")}
              >
                {yy}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    )
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <JumpButton aria-label="Chọn ngày">
          <JumpLabel period={period} />
        </JumpButton>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2" align="start">
        <Calendar
          mode="single"
          locale={vi}
          weekStartsOn={1}
          selected={parseDate(period.d)}
          defaultMonth={parseDate(period.d)}
          onSelect={(x) => {
            if (x) period.setDate(ds(x))
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

export function PeriodBar({ period, actions }: { period: ReturnType<typeof usePeriod>; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <Segmented
        label="Kỳ báo cáo"
        value={period.p}
        onChange={(v) => period.setPeriod(v as PeriodMode)}
        options={[
          { value: "d", label: "Ngày" },
          { value: "w", label: "Tuần" },
          { value: "m", label: "Tháng" },
          { value: "y", label: "Năm" },
          { value: "c", label: "Tùy chọn" },
        ]}
      />
      {period.p === "c" ? (
        <div className="flex min-w-0 items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => period.shift(-1)} aria-label="Khoảng trước">
            <ChevronLeft />
          </Button>
          <DateRangePicker from={period.a} to={period.b} onChange={period.setRange} className="min-w-56" />
          <Button variant="ghost" size="icon" onClick={() => period.shift(1)} aria-label="Khoảng sau">
            <ChevronRight />
          </Button>
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => period.shift(-1)} aria-label="Kỳ trước">
            <ChevronLeft />
          </Button>
          <PeriodJump period={period} />
          <Button variant="ghost" size="icon" onClick={() => period.shift(1)} aria-label="Kỳ sau">
            <ChevronRight />
          </Button>
          {/* "Hiện tại" chỉ hiện khi đang xem kỳ khác — bớt một nút lúc bình thường */}
          {period.a !== periodRange(period.p, today())[0] ? (
            <Button variant="outline" onClick={period.reset} aria-label="Về kỳ hiện tại">
              <Undo2 />
              <span className="max-sm:sr-only">Hiện tại</span>
            </Button>
          ) : null}
        </div>
      )}
      {actions ? <div className="flex flex-wrap gap-2 sm:ml-auto">{actions}</div> : null}
    </div>
  )
}
