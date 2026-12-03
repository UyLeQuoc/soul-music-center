/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Ô lương/giờ sửa tại chỗ: gõ số, rời ô (hoặc Enter) thì lưu. Hiện phân cách nghìn kiểu Việt. */
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { num } from "@/lib/format"
import { cn } from "@/lib/utils"

export function RateInput({ value, onSave, label, className }: { value: number; onSave: (v: number) => void; label: string; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const v = Number(draft.replace(/\D/g, "")) || 0
    setDraft(null)
    if (v !== value) onSave(v)
  }
  return (
    <div className={cn("relative", className)}>
      <Input
        inputMode="numeric"
        aria-label={label}
        placeholder="0"
        value={draft ?? (value ? num(value) : "")}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, "")
          setDraft(d ? num(Number(d)) : "")
        }}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur()
          if (e.key === "Escape") setDraft(null)
        }}
        className={cn("h-8 rounded-lg pr-7 text-right tabular-nums", !value && draft === null && "border-[var(--warning)]")}
      />
      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted">đ</span>
    </div>
  )
}

/** Ô % hoa hồng sửa tại chỗ (0–100, cho phép số lẻ), rời ô / Enter là lưu. */
export function PctInput({ value, onSave, label, className }: { value: number; onSave: (v: number) => void; label: string; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const v = Math.min(100, Math.max(0, Number(draft.replace(",", ".")) || 0))
    setDraft(null)
    if (v !== value) onSave(v)
  }
  return (
    <div className={cn("relative", className)}>
      <Input
        inputMode="decimal"
        aria-label={label}
        placeholder="0"
        value={draft ?? (value ? String(value).replace(".", ",") : "")}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d.,]/g, ""))}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur()
          if (e.key === "Escape") setDraft(null)
        }}
        className="h-8 rounded-lg pr-6 text-right tabular-nums"
      />
      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted">%</span>
    </div>
  )
}
