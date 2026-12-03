/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Liên hệ nhanh một khách: Gọi (tel:) và Zalo (zalo.me/<số>), cùng menu ⋯ (Sửa, Chuyển thành học viên, Xoá).
   Trên máy có chuột, các nút chỉ hiện khi rê / focus vào dòng (thẻ) để danh sách gọn; màn cảm ứng luôn hiện. */
import { MoreHorizontal, Pencil, Phone, Sparkles, Trash2, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { PlatformIcon } from "@/components/platform-icon"
import { phoneFmt } from "@/lib/format"
import type { Lead } from "@/lib/types"
import { cn } from "@/lib/utils"

export const firstPhone = (p: string | null | undefined) => (p ?? "").split(",")[0].trim()
export const telHref = (p: string) => `tel:${firstPhone(p).replace(/[^\d+]/g, "")}`
export const zaloHref = (p: string) => `https://zalo.me/${firstPhone(p).replace(/\D/g, "")}`

/** Lớp cho cụm nút trong dòng / thẻ có class "group": ẩn trên máy có chuột tới khi rê, focus hoặc đang mở menu. */
export const REVEAL =
  "pointer-fine:invisible pointer-fine:group-hover:visible pointer-fine:group-focus-within:visible pointer-fine:group-has-[[data-state=open]]:visible"

const stop = (e: React.SyntheticEvent) => e.stopPropagation()

export interface LeadActions {
  onEdit: (l: Lead) => void
  onConvert: (l: Lead) => void
  /** Xếp học thử miễn phí */
  onTrial?: (l: Lead) => void
  onTrash: (l: Lead) => void
}

/** Gọi · Zalo · ⋯ cho một khách. */
export function LeadQuickActions({ l, a, className }: { l: Lead; a: LeadActions; className?: string }) {
  const phone = firstPhone(l.phone)
  return (
    <div className={cn("flex shrink-0 items-center gap-0.5", REVEAL, className)} onClick={stop} onKeyDown={stop}>
      {phone ? (
        <>
          <Button asChild variant="ghost" size="icon-sm" className="max-sm:size-10">
            <a href={telHref(phone)} aria-label={`Gọi ${l.name} ${phoneFmt(phone)}`} title={`Gọi ${phoneFmt(phone)}`}>
              <Phone />
            </a>
          </Button>
          <Button asChild variant="ghost" size="icon-sm" className="max-sm:size-10">
            <a href={zaloHref(phone)} target="_blank" rel="noopener noreferrer" aria-label={`Nhắn Zalo ${l.name}`} title="Mở Zalo">
              <PlatformIcon name="Zalo" size={18} />
            </a>
          </Button>
        </>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="max-sm:size-10" aria-label={`Thao tác với ${l.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => a.onEdit(l)}>
            <Pencil /> Sửa thông tin
          </DropdownMenuItem>
          {!l.converted && a.onTrial ? (
            <DropdownMenuItem onSelect={() => a.onTrial?.(l)}>
              <Sparkles /> Xếp học thử
            </DropdownMenuItem>
          ) : null}
          {!l.converted ? (
            <DropdownMenuItem onSelect={() => a.onConvert(l)}>
              <UserPlus /> Chuyển thành học viên
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => a.onTrash(l)}>
            <Trash2 /> Xoá
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** Dòng ghi chú cuối cùng (ghi chú nhiều dòng thì lấy dòng mới nhất ở cuối). */
export const lastNote = (note: string | null | undefined) =>
  (note ?? "")
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .pop() ?? ""
