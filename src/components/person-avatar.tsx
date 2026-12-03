/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Avatar vẽ tay (DiceBear "Notionists" — Zoish, CC0 1.0), sinh ngay trên máy từ tên nên mỗi người
   luôn cùng một hình, không gọi mạng. Nền là các tông ấm hợp đỏ / vàng kim của SOUL. */
import { createAvatar } from "@dicebear/core"
import * as notionists from "@dicebear/notionists"
import { cn } from "@/lib/utils"

const BG = ["f6e3c5", "f3dcd6", "efe3d2", "e8ddd0", "f5e9d7", "f1d9cf"]
const cache = new Map<string, string>()

export function avatarUri(seed: string, opts: { wave?: boolean } = {}) {
  const key = `${opts.wave ? "w:" : ""}${seed}`
  let uri = cache.get(key)
  if (!uri) {
    uri = createAvatar(notionists, {
      seed: seed || "?",
      backgroundColor: BG,
      backgroundType: ["solid"],
      ...(opts.wave ? { gestureProbability: 100, gesture: ["hand", "ok", "waveLongArm", "point"] } : { gestureProbability: 0 }),
    }).toDataUri()
    cache.set(key, uri)
  }
  return uri
}

export function PersonAvatar({ name, seed, size = 32, className, ring = true }: { name: string; seed?: string; size?: number; className?: string; ring?: boolean }) {
  return (
    <img
      src={avatarUri(seed ?? name)}
      alt=""
      aria-hidden
      width={size}
      height={size}
      draggable={false}
      className={cn("shrink-0 rounded-full bg-[#f6efe7] select-none", ring && "ring-1 ring-black/5", className)}
      style={{ width: size, height: size }}
    />
  )
}
