/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
import { useEffect, useState } from "react"
import { pad, today } from "@/lib/format"

const read = () => {
  const d = new Date()
  return { date: today(), time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, minutes: d.getHours() * 60 + d.getMinutes() }
}

/** Ngày và giờ hiện tại, cập nhật mỗi phút (để nhãn "Đang học", "Đến giờ" tự đổi). */
export function useNow() {
  const [now, setNow] = useState(read)
  useEffect(() => {
    const t = window.setInterval(() => setNow(read()), 60_000)
    return () => window.clearInterval(t)
  }, [])
  return now
}
