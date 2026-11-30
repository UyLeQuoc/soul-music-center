/* Chọn kỳ báo cáo (Ngày · Tuần · Tháng · Năm) + ‹ › — dùng chung cho Báo cáo, Tài chính, Marketing.
   Giữ trong URL (?ky=m&ngay=2026-11-30) để chép link mở ra đúng kỳ. */
import type { ReactNode } from "react"
import { useSearchParams } from "react-router"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/schedule/shared"
import { periodRange, shiftPeriod, type Period } from "@/lib/domain"
import { today } from "@/lib/format"

export function usePeriod(defaultPeriod: Period = "m") {
  const [params, setParams] = useSearchParams()
  const p = (["d", "w", "m", "y"].includes(params.get("ky") ?? "") ? params.get("ky") : defaultPeriod) as Period
  const d = params.get("ngay") ?? today()
  const set = (np: Period, nd: string) =>
    setParams(
      (x) => {
        x.set("ky", np)
        x.set("ngay", nd)
        return x
      },
      { replace: true },
    )
  const [a, b, label] = periodRange(p, d)
  return { p, d, a, b, label, setPeriod: (np: Period) => set(np, d), shift: (n: number) => set(p, shiftPeriod(p, d, n)), reset: () => set(p, today()) }
}

export function PeriodBar({ period, actions }: { period: ReturnType<typeof usePeriod>; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <Segmented
        label="Kỳ báo cáo"
        value={period.p}
        onChange={(v) => period.setPeriod(v as Period)}
        options={[
          { value: "d", label: "Ngày" },
          { value: "w", label: "Tuần" },
          { value: "m", label: "Tháng" },
          { value: "y", label: "Năm" },
        ]}
      />
      <div className="flex min-w-0 items-center gap-1">
        <Button variant="ghost" size="icon" onClick={() => period.shift(-1)} aria-label="Kỳ trước">
          <ChevronLeft />
        </Button>
        <Button variant="outline" onClick={period.reset}>
          Hiện tại
        </Button>
        <Button variant="ghost" size="icon" onClick={() => period.shift(1)} aria-label="Kỳ sau">
          <ChevronRight />
        </Button>
        <span className="ml-2 truncate text-sm font-medium tabular-nums">{period.label}</span>
      </div>
      {actions ? <div className="flex flex-wrap gap-2 sm:ml-auto">{actions}</div> : null}
    </div>
  )
}
