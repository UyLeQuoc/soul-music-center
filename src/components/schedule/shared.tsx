/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Khối nhỏ dùng chung cho Lịch học, Giáo viên, Nhân viên. */
import type { ReactNode } from "react"
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/common"
import { vdShort } from "@/lib/format"
import type { ClassRow } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Nút ⋯ cuối dòng: Sửa, Xoá (xoá = chuyển vào thùng rác, có Hoàn tác). */
export function RowActions({ onEdit, onDelete, label }: { onEdit: () => void; onDelete: () => void; label: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác: ${label}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Sửa
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 /> Xoá
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Chọn một trong vài chế độ xem (cùng khuôn nhóm nút trạng thái GV ở Điểm danh). */
export function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  label: string
}) {
  return (
    <div className="flex h-10 w-fit max-w-full items-center overflow-x-auto rounded-xl border border-border-strong bg-surface p-1 scrollbar-clean" role="tablist" aria-label={label}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-8 shrink-0 cursor-pointer rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
              active ? "bg-secondary font-medium text-foreground" : "text-muted hover:bg-item-hover hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Giờ của một ca (qua nửa đêm thì cộng 24h), như shh() của app cũ. */
export function shiftHours(from: string, to: string) {
  const f = (from || "0:0").split(":").map(Number)
  const t = (to || "0:0").split(":").map(Number)
  const h = (t[0] * 60 + t[1] - (f[0] * 60 + f[1])) / 60
  return h < 0 ? h + 24 : h
}

/** Nhãn "Học bù dd/mm" cho lịch học bù (chỉ hiện đúng ngày bù, học xong tự rời khỏi lịch). */
export function MakeupBadge({ c }: { c: ClassRow }) {
  if (!c.is_makeup) return null
  if ((c.meta as { trial_lead?: string } | undefined)?.trial_lead) return <Badge className="bg-[#e3ebfa] text-[#23407a]">Học thử{c.makeup_date ? ` ${vdShort(c.makeup_date)}` : ""}</Badge>
  return <Badge tone="warning">Học bù{c.makeup_date ? ` ${vdShort(c.makeup_date)}` : ""}</Badge>
}
