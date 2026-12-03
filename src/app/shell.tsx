/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Khung app — bộ mặt Dark Sidebar (P13): sidebar tối khoá theme, nội dung nền xám, header trắng h-16.
   Dưới lg: thanh điều hướng dưới (4 mục + Thêm), sidebar thành sheet "Thêm". */
import { Suspense, useState } from "react"
import { motion, useReducedMotion } from "motion/react"
import { PersonAvatar } from "@/components/person-avatar"
import { NavLink, Navigate, Outlet, useLocation } from "react-router"
import { ChevronsUpDown, AlertTriangle, Building2, KeyRound, LogOut, Menu, RefreshCw, Search } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useBranch } from "@/lib/branch"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/common"
import { FormDialog } from "@/components/form-dialog"
import { QuickSearch, QuickSearchButton } from "@/components/quick-search"
import { StudentPanelProvider } from "@/components/student-panel"
import { errorText, supabase } from "@/lib/supabase"
import { displayName, useAuth } from "@/lib/auth"
import { ROLE_LABEL } from "@/lib/labels"
import { useModelState } from "@/lib/model-context"
import { cn } from "@/lib/utils"
import { ALL_ITEMS, MOBILE_TABS, NAV, TEACHER_MOBILE_TABS, titleOf } from "./nav"

function useBadges() {
  const { model } = useModelState()
  if (!model) return {} as Record<string, number>
  const unpaid = model.db.invoices.filter((i) => !i.deleted_at && !i.paid).length
  return { "/hoc-phi": unpaid } as Record<string, number>
}

function SidebarNav({ onNavigate, onSearch }: { onNavigate?: () => void; onSearch?: () => void }) {
  const { canSee } = useAuth()
  const badges = useBadges()
  return (
    <nav className="flex flex-col px-3 py-3" aria-label="Điều hướng chính">
      {onSearch ? <QuickSearchButton onOpen={onSearch} className="mb-3" /> : null}
      {NAV.map((g, gi) => {
        const items = g.items.filter((i) => canSee(i.to))
        if (!items.length) return null
        return (
          <div key={gi} className="mt-4 first:mt-0">
            {g.label ? <p className="flex h-10 items-center px-3 text-xs font-medium tracking-wide text-muted uppercase">{g.label}</p> : null}
            <div className="flex flex-col gap-1">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-sm text-foreground/70 outline-hidden transition-colors",
                      !isActive && "hover:bg-item-hover hover:text-foreground",
                      isActive && "bg-primary-light font-medium text-primary",
                    )
                  }
                >
                  <item.icon className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{item.label}</span>
                  {badges[item.to] ? <span className="ml-auto shrink-0 text-xs tabular-nums opacity-80">{badges[item.to]}</span> : null}
                </NavLink>
              ))}
            </div>
          </div>
        )
      })}
    </nav>
  )
}

function Brand() {
  return (
    <div className="flex h-16 shrink-0 items-center border-b border-border px-5">
      <img src="/brand/logo-gold.png" alt="SOUL Music Center" className="h-9 w-auto select-none" draggable={false} />
    </div>
  )
}

/** Chọn chi nhánh: chỉ hiện khi tài khoản vào được từ 2 chi nhánh trở lên. */
function BranchSwitcher() {
  const { branches, branchId, setBranchId } = useBranch()
  if (branches.length < 2) return null
  return (
    <div className="px-3 pt-3">
      <Select value={branchId} onValueChange={setBranchId}>
        <SelectTrigger className="min-h-10 w-full border-border-strong bg-transparent text-foreground whitespace-normal data-[size=default]:h-auto" aria-label="Chi nhánh đang xem">
          {/* Tên chi nhánh dài thì xuống dòng trong ô, luôn đọc đủ, không tràn ra ngoài sidebar */}
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <Building2 className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1 text-left leading-snug text-pretty">
              <SelectValue />
            </span>
          </span>
        </SelectTrigger>
        <SelectContent>
          {branches.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function AccountBox() {
  const { profile, signOut } = useAuth()
  const [pw, setPw] = useState(false)
  const name = displayName(profile)
  return (
    <div className="border-t border-border p-3">
      {/* Một nút tài khoản (đổi mật khẩu, đăng xuất trong menu) để tên và vai trò đủ chỗ, không bị cắt */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-item-hover" aria-label="Tài khoản của bạn">
            <PersonAvatar name={name} size={34} ring={false} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium" title={name}>
                {name}
              </span>
              <span className="block text-xs text-muted">{profile ? ROLE_LABEL[profile.role] : ""}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-56">
          <DropdownMenuItem onSelect={() => setPw(true)}>
            <KeyRound /> Đổi mật khẩu
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => void signOut()}>
            <LogOut /> Đăng xuất
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <FormDialog
        open={pw}
        onOpenChange={setPw}
        title="Đổi mật khẩu"
        initial={{ password: "", confirm: "" }}
        fields={[
          { key: "password", label: "Mật khẩu mới", type: "password", required: true, hint: "Ít nhất 8 ký tự" },
          { key: "confirm", label: "Nhập lại mật khẩu mới", type: "password", required: true },
        ]}
        submitLabel="Đổi mật khẩu"
        onSubmit={async (v) => {
          const p = String(v.password)
          if (p.length < 8) return "Mật khẩu cần ít nhất 8 ký tự"
          if (p !== v.confirm) return "Hai lần nhập không giống nhau"
          const { error } = await supabase.auth.updateUser({ password: p })
          if (error) return errorText(error)
          toast.success("Đã đổi mật khẩu")
        }}
      />
    </div>
  )
}

/** Khung chờ giống hình trang thật: hàng lọc, ô số liệu, danh sách có avatar. */
function LoadingBody() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Đang tải dữ liệu">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 w-full rounded-xl sm:w-72" />
        <Skeleton className="h-10 w-36 rounded-xl" />
        <Skeleton className="h-10 w-36 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-card">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="size-8 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-surface shadow-card">
        <div className="flex items-center gap-3 px-5 pt-4 pb-3">
          <Skeleton className="size-9 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-3 border-t border-border px-5 py-3">
            <Skeleton className="size-9 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4" style={{ width: `${40 + ((i * 17) % 35)}%` }} />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="hidden h-8 w-24 rounded-lg sm:block" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function Shell() {
  const { pathname } = useLocation()
  const { model, isLoading, error } = useModelState()
  const { isTeacher, canSee } = useAuth()
  const [moreOpen, setMoreOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const { branches, branch } = useBranch()
  const reduceMotion = useReducedMotion()
  const title = titleOf(pathname)
  const item = ALL_ITEMS.find((i) => i.to === pathname)
  const forbidden = !canSee(pathname)
  const forbiddenTitle =
    item?.roles?.length === 1 && item.roles[0] === "admin"
      ? "Chỉ quản trị viên xem được trang này"
      : item?.roles?.includes("manager")
        ? "Chỉ quản lý và quản trị viên xem được trang này"
        : item?.roles?.includes("branch_admin")
          ? "Chỉ quản trị viên xem được trang này"
          : "Bạn không có quyền xem trang này"
  const mobileTabs = (isTeacher ? TEACHER_MOBILE_TABS : MOBILE_TABS).filter((to) => canSee(to))

  if (isTeacher && forbidden) return <Navigate to="/lich-hoc" replace />

  return (
    <StudentPanelProvider>
    <div className="min-h-dvh">
      {/* Sidebar desktop */}
      <aside className="force-dark fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-surface text-foreground lg:flex">
        <Brand />
        <BranchSwitcher />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SidebarNav onSearch={() => setSearchOpen(true)} />
        </div>
        <AccountBox />
      </aside>

      <div className="flex min-w-0 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-surface px-4 shadow-[0_1px_0_rgb(60_30_20/0.03)] before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-linear-to-r before:from-primary before:via-primary before:to-gold before:content-[''] lg:px-6">
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold">
            {title}
            {branches.length > 1 && branch ? <span className="ml-2 text-sm font-normal text-muted">· {branch.name}</span> : null}
          </h1>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setSearchOpen(true)} aria-label="Tìm nhanh">
            <Search />
          </Button>
        </header>

        <main className="min-w-0 flex-1 px-4 py-4 pb-24 sm:px-6 sm:py-6 lg:pb-8">
          {forbidden ? (
            <EmptyState icon={AlertTriangle} title={forbiddenTitle} />
          ) : error && !model ? (
            <EmptyState
              icon={AlertTriangle}
              title="Không tải được dữ liệu"
              description="Kiểm tra kết nối mạng rồi thử lại."
              action={
                <Button onClick={() => location.reload()}>
                  <RefreshCw /> Tải lại
                </Button>
              }
            />
          ) : isLoading || !model ? (
            <LoadingBody />
          ) : (
            <Suspense fallback={<LoadingBody />}>
              <motion.div
                key={pathname}
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
              >
                <Outlet />
              </motion.div>
            </Suspense>
          )}
        </main>
      </div>

      {/* Thanh dưới trên điện thoại */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid h-16 border-t border-border-strong bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        style={{ gridTemplateColumns: `repeat(${mobileTabs.length + 1}, minmax(0, 1fr))` }}
        aria-label="Điều hướng nhanh"
      >
        {mobileTabs.map((to) => {
          const it = ALL_ITEMS.find((i) => i.to === to)!
          return (
            <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => cn("flex flex-col items-center justify-center gap-1 text-[12px] leading-tight tracking-tight", isActive ? "font-medium text-primary" : "text-muted")}>
              <it.icon className="size-5" aria-hidden />
              <span className="max-w-full truncate px-0.5">{it.label}</span>
            </NavLink>
          )
        })}
        <button type="button" onClick={() => setMoreOpen(true)} className={cn("flex cursor-pointer flex-col items-center justify-center gap-1 text-[12px] leading-tight tracking-tight", !mobileTabs.includes(pathname) ? "font-medium text-primary" : "text-muted")}>
          <Menu className="size-5" aria-hidden />
          <span>Thêm</span>
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="left" className="force-dark w-72 gap-0 bg-surface p-0 text-foreground" showCloseButton={false}>
          <SheetTitle className="sr-only">Điều hướng</SheetTitle>
          <Brand />
          <BranchSwitcher />
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SidebarNav onNavigate={() => setMoreOpen(false)} onSearch={() => { setMoreOpen(false); setSearchOpen(true) }} />
          </div>
          <AccountBox />
        </SheetContent>
      </Sheet>
      <QuickSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
    </StudentPanelProvider>
  )
}
