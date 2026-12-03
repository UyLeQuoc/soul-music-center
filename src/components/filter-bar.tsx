/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Bộ lọc dùng chung cho mọi trang — cùng khuôn với Lịch học:
   một hàng (ô tìm bên trái, các ô chọn, "Xoá lọc" chỉ hiện khi đang lọc), lưu trên URL để chép link
   mở ra đúng cách xem, một dòng "Đang lọc: N … khớp", và khối rỗng "Không có … khớp bộ lọc". */
import { Children, cloneElement, isValidElement, useEffect, useState, type ReactElement, type ReactNode } from "react"
import { useSearchParams } from "react-router"
import { SlidersHorizontal, X } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EmptyState } from "@/components/common"
import { cn } from "@/lib/utils"

/** Giá trị "tất cả" của ô chọn (Radix Select không nhận chuỗi rỗng). */
export const ALL = "__all"

/**
 * Đọc / ghi các bộ lọc trên URL. `keys` là các tham số thuộc bộ lọc (để "Xoá lọc" gỡ đúng chúng,
 * không đụng tham số khác của trang như ?xem=, ?ngay=).
 */
export function useUrlFilters<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams()
  const get = (k: K) => params.get(k) ?? ""
  const set = (k: K, v: string | boolean | null | undefined) =>
    setParams(
      (p) => {
        const val = typeof v === "boolean" ? (v ? "1" : "") : (v ?? "")
        if (!val || val === ALL) p.delete(k)
        else p.set(k, val)
        return p
      },
      { replace: true },
    )
  /** Ghi nhiều tham số một lần (tránh hai lần setParams đè nhau). */
  const setMany = (patch: Partial<Record<K, string | null>>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(patch) as [K, string | null][]) {
          if (!v || v === ALL) p.delete(k)
          else p.set(k, v)
        }
        return p
      },
      { replace: true },
    )
  const clear = () =>
    setParams(
      (p) => {
        for (const k of keys) p.delete(k)
        return p
      },
      { replace: true },
    )
  const active = keys.some((k) => !!params.get(k))
  const count = keys.filter((k) => !!params.get(k)).length
  return { get, set, setMany, clear, active, count }
}

/**
 * Hàng lọc theo kiểu "hiện dần" (NN/g progressive disclosure): ô tìm và `inline` ô chọn đầu tiên nằm ngoài,
 * các ô chọn còn lại gom vào nút "Bộ lọc (n)"; bộ lọc đang bật trong đó hiện thành chip có ×.
 * Thứ tự ô chọn trong JSX = mức hay dùng. Điện thoại: mọi ô chọn vào nút Bộ lọc.
 */
export function FilterBar({ children, className, inline = 1 }: { children: ReactNode; className?: string; inline?: number }) {
  const wide = useWide()
  const items = Children.toArray(children)
  const selects = items.filter((c) => isValidElement(c) && c.type === FilterSelect) as ReactElement<FilterSelectProps>[]
  let keep = wide ? inline : 0
  // Một ô chọn trong nút "Bộ lọc" chỉ thêm một lần bấm — gom khi có từ 2 ô trở lên.
  if (selects.length - keep < 2) keep = selects.length
  const hidden = selects.slice(keep)
  const hiddenSet = new Set(hidden)
  const activeHidden = hidden.filter((el) => !!el.props.value && el.props.value !== ALL)
  const button = hidden.length ? (
    <Popover key="__filters">
      <PopoverTrigger asChild>
        <Button variant="outline" className={cn(activeHidden.length && "border-primary/40 text-primary")}>
          <SlidersHorizontal />
          Bộ lọc{activeHidden.length ? ` (${activeHidden.length})` : ""}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-col gap-3 p-3">
        {hidden.map((el, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">{el.props.label.replace(/^Lọc theo /i, "").replace(/^./, (x) => x.toUpperCase())}</span>
            {cloneElement(el, { className: "w-full sm:w-full" })}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  ) : null
  // Nút "Bộ lọc" đứng đúng chỗ các ô chọn bị gom (sau ô tìm, trước "Xoá lọc" / dòng đếm)
  const row: ReactNode[] = []
  for (const c of items) {
    if (hiddenSet.has(c as ReactElement<FilterSelectProps>)) {
      if (c === hidden[0]) row.push(button)
      continue
    }
    row.push(c)
  }
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:flex-wrap sm:items-center">{row}</div>
      {activeHidden.length ? (
        <div className="flex flex-wrap gap-1.5">
          {activeHidden.map((el, i) => {
            const o = el.props.options.find((x) => x.value === el.props.value)
            return (
              <button
                key={i}
                type="button"
                onClick={() => el.props.onChange("")}
                className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-primary/25 bg-primary-light px-3 text-sm text-primary transition-colors hover:bg-primary/10"
                aria-label={`Bỏ lọc ${o?.label ?? el.props.value}`}
              >
                {o?.label ?? el.props.value}
                <X className="size-3.5" aria-hidden />
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

function useWide(px = 640) {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia(`(min-width: ${px}px)`).matches)
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${px}px)`)
    const on = () => setWide(mq.matches)
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [px])
  return wide
}

export interface FilterOption {
  value: string
  label: string
  count?: number
  /** Icon trước nhãn (logo nền tảng…) */
  icon?: ReactNode
}

interface FilterSelectProps {
  value: string
  onChange: (v: string) => void
  allLabel: string
  options: FilterOption[]
  /** Nhãn cho trình đọc màn hình, ví dụ "Lọc theo giáo viên" (cũng là tiêu đề trong nút Bộ lọc) */
  label: string
  className?: string
}
/** Ô chọn một giá trị, có mục "tất cả" đầu danh sách; đang lọc thì viền màu nhấn. */
export function FilterSelect({ value, onChange, allLabel, options, label, className }: FilterSelectProps) {
  const v = value || ALL
  const on = v !== ALL
  return (
    <Select value={v} onValueChange={(x) => onChange(x === ALL ? "" : x)}>
      <SelectTrigger className={cn("w-full min-w-0 sm:w-40", on && "border-primary/40 text-primary", className)} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.icon}
            {o.label}
            {o.count !== undefined ? <span className="ml-1 text-muted tabular-nums">· {o.count}</span> : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** "Xoá lọc": chỉ hiện khi đang lọc. */
export function ClearFilters({ show, onClear, className }: { show: boolean; onClear: () => void; className?: string }) {
  if (!show) return null
  return (
    <Button variant="ghost" onClick={onClear} className={className}>
      Xoá lọc
    </Button>
  )
}

/** Dòng phụ "Đang lọc: N … khớp" — khi không lọc thì hiện `idle` (nếu có). */
export function ResultCount({ show, count, unit, idle, className }: { show: boolean; count: number; unit: string; idle?: ReactNode; className?: string }) {
  if (!show && !idle) return null
  return (
    <p className={cn("text-sm text-muted", className)}>
      {show ? (
        <>
          Đang lọc: <span className="font-medium text-foreground tabular-nums">{count}</span> {unit} khớp
        </>
      ) : (
        idle
      )}
    </p>
  )
}

/** Khối rỗng khi bộ lọc không ra kết quả nào. */
export function NoMatch({ what, onClear, className }: { what: string; onClear?: () => void; className?: string }) {
  return (
    <EmptyState
      className={className}
      icon={SlidersHorizontal}
      title={`Không có ${what} khớp bộ lọc`}
      description="Thử bỏ bớt điều kiện lọc hoặc đổi từ khoá tìm."
      action={onClear ? <Button onClick={onClear}>Xoá lọc</Button> : null}
    />
  )
}

/** Đếm số phần tử theo khoá — để hiện "· N" cạnh từng lựa chọn. */
export function countBy<T>(rows: T[], key: (r: T) => string | null | undefined) {
  const out = new Map<string, number>()
  for (const r of rows) {
    const k = key(r) ?? ""
    out.set(k, (out.get(k) ?? 0) + 1)
  }
  return out
}
