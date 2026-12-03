/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Icon nền tảng / nguồn khách: logo thật (thesvg.org, MIT) cho mạng xã hội, icon nét cho nguồn khác.
   Logo nằm trong app (src/assets/platforms), không tải từ mạng ngoài. */
import type { ReactNode } from "react"
import { CircleEllipsis, CircleHelp, DoorOpen, Globe, Handshake, PartyPopper, type LucideIcon } from "lucide-react"
import facebook from "@/assets/platforms/facebook.svg"
import google from "@/assets/platforms/google.svg"
import instagram from "@/assets/platforms/instagram.svg"
import threads from "@/assets/platforms/threads.svg"
import tiktok from "@/assets/platforms/tiktok.svg"
import youtube from "@/assets/platforms/youtube.svg"
import zalo from "@/assets/platforms/zalo.svg"
import { cn } from "@/lib/utils"

const LOGO: Record<string, string> = {
  Facebook: facebook,
  TikTok: tiktok,
  Instagram: instagram,
  Threads: threads,
  Zalo: zalo,
  YouTube: youtube,
  Google: google,
}
const GLYPH: Record<string, LucideIcon> = {
  Website: Globe,
  "Sự kiện": PartyPopper,
  "Giới thiệu": Handshake,
  "Vãng lai": DoorOpen,
  Khác: CircleEllipsis,
}

/** Icon vuông của một nền tảng / nguồn (mặc định 16px). Không biết tên thì dấu hỏi. */
export function PlatformIcon({ name, size = 16, className }: { name: string | null | undefined; size?: number; className?: string }) {
  const src = name ? LOGO[name] : undefined
  if (src) return <img src={src} alt="" aria-hidden width={size} height={size} draggable={false} className={cn("shrink-0 object-contain", className)} style={{ width: size, height: size }} />
  const Icon = (name && GLYPH[name]) || CircleHelp
  return <Icon aria-hidden className={cn("shrink-0 text-muted", className)} style={{ width: size, height: size }} />
}

/** Icon + tên, dùng trong ô chọn và danh sách. */
export function PlatformLabel({ name, children, size = 16, className }: { name: string; children?: ReactNode; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <PlatformIcon name={name} size={size} />
      <span className="truncate">{children ?? name}</span>
    </span>
  )
}

/** Thẻ nền tảng trong bảng (thay Badge chữ trơn). Trống thì "Chưa rõ" màu cảnh báo. */
export function PlatformBadge({ name, className }: { name: string | null | undefined; className?: string }) {
  if (!name)
    return <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-[var(--warning-bg)] px-2 text-xs font-medium whitespace-nowrap text-[var(--warning)]", className)}>Chưa rõ</span>
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-2 text-xs font-medium whitespace-nowrap", className)}>
      <PlatformIcon name={name} size={14} />
      {name}
    </span>
  )
}
