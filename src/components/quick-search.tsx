/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Ô tìm nhanh toàn app (Ctrl/⌘ + K hoặc phím "/"): học viên → mở hồ sơ, giáo viên / khách tiềm năng →
   mở trang đã lọc sẵn (?q=), trang và việc hay làm → đi tới ngay. Gõ không dấu vẫn ra. */
import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { ClipboardCheck, Receipt, Search, UserPlus, Users } from "lucide-react"
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { useStudentPanel } from "@/components/student-panel"
import { ALL_ITEMS } from "@/app/nav"
import { useAuth } from "@/lib/auth"
import { live } from "@/lib/domain"
import { byName, searchKey } from "@/lib/format"
import { useModelState } from "@/lib/model-context"
import { cn } from "@/lib/utils"
import { PersonAvatar } from "@/components/person-avatar"

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)

export function QuickSearchButton({ onOpen, className }: { onOpen: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex h-10 w-full cursor-pointer items-center gap-2 rounded-xl border border-border-strong bg-surface px-3 text-left text-sm text-muted transition-colors hover:bg-item-hover hover:text-foreground",
        className,
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className="flex-1 truncate">Tìm nhanh…</span>
      <kbd className="hidden shrink-0 rounded-md border border-border-strong px-1.5 font-sans text-[11px] sm:inline">{isMac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  )
}

export function QuickSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { model } = useModelState()
  const { isTeacher, canSee } = useAuth()
  const navigate = useNavigate()
  const panel = useStudentPanel()
  const [q, setQ] = useState("")

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault()
        onOpenChange(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onOpenChange])

  useEffect(() => {
    if (!open) setQ("")
  }, [open])

  if (!model) return null
  const go = (to: string) => {
    onOpenChange(false)
    navigate(to)
  }
  const students = canSee("/hoc-vien") ? model.students.slice().sort(byName) : []
  const teachers = !isTeacher ? model.teachers.slice().sort(byName) : []
  const leads = canSee("/tiem-nang") ? live(model.db.leads).filter((l) => !l.converted) : []
  const quickActions = [
    { to: "/diem-danh", value: "diem danh hom nay", icon: ClipboardCheck, label: "Điểm danh hôm nay" },
    { to: "/hoc-phi?tao=1", value: "tao phieu hoc phi", icon: Receipt, label: "Tạo phiếu học phí" },
    { to: "/hoc-vien?them=1", value: "dang ky hoc vien them hoc vien", icon: Users, label: "Đăng ký học viên" },
    { to: "/tiem-nang?them=1", value: "them tiem nang", icon: UserPlus, label: "Thêm khách tiềm năng" },
  ].filter((a) => canSee(a.to))
  const short = !searchKey(q)

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Tìm nhanh"
      description={isTeacher ? "Đi nhanh tới Lịch học hoặc Lịch rảnh" : "Tìm học viên, giáo viên, khách tiềm năng hoặc trang"}
      className="sm:max-w-xl"
    >
      <Command filter={(value, search) => (searchKey(value).includes(searchKey(search)) ? 1 : 0)}>
      <CommandInput placeholder="Gõ tên, không cần dấu…" value={q} onValueChange={setQ} />
      <CommandList className="max-h-[min(60dvh,420px)]">
        <CommandEmpty>Không tìm thấy</CommandEmpty>
        {short && quickActions.length ? (
          <CommandGroup heading="Việc hay làm">
            {quickActions.map((a) => (
              <CommandItem key={a.to} value={a.value} onSelect={() => go(a.to)}>
                <a.icon /> {a.label}
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        {canSee("/hoc-vien") ? (
          <CommandGroup heading="Học viên">
            {(short ? students.slice(0, 6) : students).map((s) => (
              <CommandItem
                key={s.id}
                value={`hv ${searchKey(s.name)} ${searchKey(s.parent)} ${s.code} ${s.phone}`}
                onSelect={() => {
                  onOpenChange(false)
                  panel.open(s.id)
                }}
              >
                <PersonAvatar name={s.name} seed={s.id} size={22} ring={false} />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="shrink-0 text-xs text-muted">
                  {s.subject} · còn {model.remaining.get(s.id) ?? 0}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        {!short ? (
          <>
            {!isTeacher ? (
              <CommandGroup heading="Giáo viên">
                {teachers.map((t) => (
                  <CommandItem key={t.id} value={`gv ${searchKey(t.name)} ${t.phone}`} onSelect={() => go(`/giao-vien?q=${encodeURIComponent(t.name)}`)}>
                    <PersonAvatar name={t.name} seed={t.id} size={22} ring={false} /> {t.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {canSee("/tiem-nang") ? (
              <CommandGroup heading="Khách tiềm năng">
                {leads.map((l) => (
                  <CommandItem key={l.id} value={`tn ${searchKey(l.name)} ${searchKey(l.parent)} ${l.phone}`} onSelect={() => go(`/tiem-nang?q=${encodeURIComponent(l.name)}`)}>
                    <PersonAvatar name={l.name} seed={l.id} size={22} ring={false} />
                    <span className="min-w-0 flex-1 truncate">{l.name}</span>
                    <span className="shrink-0 text-xs text-muted">{l.status}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </>
        ) : null}
        <CommandGroup heading="Trang">
          {ALL_ITEMS.filter((i) => canSee(i.to)).map((i) => (
            <CommandItem key={i.to} value={`trang ${searchKey(i.label)}`} onSelect={() => go(i.to)}>
              <i.icon /> {i.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      </Command>
    </CommandDialog>
  )
}
