/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Nhãn trạng thái dùng chung, để cùng một trạng thái ở mọi trang có cùng chữ, cùng màu:
   điểm danh (Có mặt / Phép / Không phép / Học bù), số buổi còn lại, phiếu học phí (Đã thu / Chưa thu / quá hạn). */
import { AlarmClock } from "lucide-react"
import { Badge } from "@/components/common"
import { MARK_LABEL } from "@/lib/constants"
import { shiftDate, today, vdShort } from "@/lib/format"
import type { Invoice, MarkStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

export const MARK_TONE = { P: "success", L: "warning", A: "danger", B: "primary" } as const
/** Vàng kim thương hiệu cho trạng thái tích cực (Học bù, Đang học) để không lẫn với đỏ của lỗi / Không phép. */
export const GOLD_BADGE = "bg-gold/20 text-[#6b4e0f]"

export function MarkBadge({ st, className }: { st: MarkStatus; className?: string }) {
  return (
    <Badge tone={MARK_TONE[st]} className={cn(st === "B" && GOLD_BADGE, className)}>
      {MARK_LABEL[st]}
    </Badge>
  )
}

/** Còn 1 buổi trở xuống là cần báo học phí: đỏ. */
export const isLow = (n: number) => n <= 1
/** "còn N buổi" — cùng màu ở mọi nơi. */
export function RemainingText({ n, className, bare }: { n: number; className?: string; /** chỉ số, không chữ "còn … buổi" */ bare?: boolean }) {
  return (
    <span className={cn("shrink-0 tabular-nums", isLow(n) ? "font-medium text-[var(--error-strong)]" : "text-muted", className)}>
      {bare ? n : `còn ${n} buổi`}
    </span>
  )
}

/** Phiếu chưa thu lập từ hơn 7 ngày trước: nhắc gọi lại. */
export const OVERDUE_DAYS = 7
export const isOverdue = (i: Invoice) => !i.paid && i.issue_date < shiftDate(today(), -OVERDUE_DAYS)

export function InvoiceStatus({ i }: { i: Invoice }) {
  if (i.paid) return <Badge tone="success">Đã thu {vdShort(i.paid_date)}</Badge>
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone="warning">Chưa thu</Badge>
      {isOverdue(i) ? (
        <Badge tone="danger">
          <AlarmClock className="size-3" aria-hidden /> Quá {OVERDUE_DAYS} ngày
        </Badge>
      ) : null}
    </span>
  )
}
