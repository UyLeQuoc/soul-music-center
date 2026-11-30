/* Khung app — bộ mặt Dark Sidebar (P13): sidebar tối khoá theme, nội dung nền xám, header trắng h-16.
   Dưới lg: thanh điều hướng dưới (4 mục + Thêm), sidebar thành sheet "Thêm". */
import { Suspense, useState } from "react"
import { NavLink, Outlet, useLocation } from "react-router"
import { AlertTriangle, KeyRound, LogOut, Menu, Music2, RefreshCw, Search } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/common"
import { FormDialog } from "@/components/form-dialog"
import { QuickSearch, QuickSearchButton } from "@/components/quick-search"
import { StudentPanelProvider } from "@/components/student-panel"
import { errorText, supabase } from "@/lib/supabase"
import { displayName, useAuth } from "@/lib/auth"
import { initials } from "@/lib/format"
import { useModelState } from "@/lib/model-context"
import { cn } from "@/lib/utils"
import { ALL_ITEMS, MOBILE_TABS, NAV, titleOf } from "./nav"

function useBadges() {
  const { model } = useModelState()
  if (!model) return {} as Record<string, number>
  const unpaid = model.db.invoices.filter((i) => !i.deleted_at && !i.paid).length
  return { "/hoc-phi": unpaid } as Record<string, number>
}

function SidebarNav({ onNavigate, onSearch }: { onNavigate?: () => void; onSearch?: () => void }) {
  const { isAdmin } = useAuth()
  const badges = useBadges()
  return (
    <nav className="flex flex-col px-3 py-3" aria-label="Điều hướng chính">
      {onSearch ? <QuickSearchButton onOpen={onSearch} className="mb-3" /> : null}
      {NAV.map((g, gi) => {
        const items = g.items.filter((i) => !i.adminOnly || isAdmin)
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
  const { model } = useModelState()
  return (
    <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-border px-5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Music2 className="size-4" aria-hidden />
      </span>
      <span className="truncate text-sm font-semibold">{model?.settings.center_name || "SOUL MUSIC CENTER"}</span>
    </div>
  )
}

function AccountBox() {
  const { profile, signOut } = useAuth()
  const [pw, setPw] = useState(false)
  const name = displayName(profile)
  return (
    <div className="border-t border-border p-3">
      <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium">{initials(name)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs text-muted">{profile?.role === "admin" ? "Quản trị viên" : "Nhân viên"}</p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setPw(true)} aria-label="Đổi mật khẩu" title="Đổi mật khẩu">
          <KeyRound />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={signOut} aria-label="Đăng xuất" title="Đăng xuất" className="text-[var(--danger)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]">
          <LogOut />
        </Button>
      </div>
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

function LoadingBody() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Đang tải dữ liệu">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  )
}

export function Shell() {
  const { pathname } = useLocation()
  const { model, isLoading, error } = useModelState()
  const { isAdmin } = useAuth()
  const [moreOpen, setMoreOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const title = titleOf(pathname)
  const item = ALL_ITEMS.find((i) => i.to === pathname)
  const forbidden = item?.adminOnly && !isAdmin

  return (
    <StudentPanelProvider>
    <div className="min-h-dvh">
      {/* Sidebar desktop */}
      <aside className="force-dark fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-surface text-foreground lg:flex">
        <Brand />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SidebarNav onSearch={() => setSearchOpen(true)} />
        </div>
        <AccountBox />
      </aside>

      <div className="flex min-w-0 flex-col lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-surface px-4 lg:px-6">
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h1>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setSearchOpen(true)} aria-label="Tìm nhanh">
            <Search />
          </Button>
        </header>

        <main className="min-w-0 flex-1 px-4 py-4 pb-24 sm:px-6 sm:py-6 lg:pb-8">
          {forbidden ? (
            <EmptyState icon={AlertTriangle} title="Chỉ quản trị viên xem được trang này" />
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
              <Outlet />
            </Suspense>
          )}
        </main>
      </div>

      {/* Thanh dưới trên điện thoại */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 border-t border-border-strong bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Điều hướng nhanh">
        {MOBILE_TABS.map((to) => {
          const it = ALL_ITEMS.find((i) => i.to === to)!
          return (
            <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => cn("flex flex-col items-center justify-center gap-1 text-xs", isActive ? "font-medium text-primary" : "text-muted")}>
              <it.icon className="size-5" aria-hidden />
              <span className="max-w-full truncate px-1">{it.label}</span>
            </NavLink>
          )
        })}
        <button type="button" onClick={() => setMoreOpen(true)} className={cn("flex cursor-pointer flex-col items-center justify-center gap-1 text-xs", !MOBILE_TABS.includes(pathname) ? "font-medium text-primary" : "text-muted")}>
          <Menu className="size-5" aria-hidden />
          <span>Thêm</span>
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="left" className="force-dark w-72 gap-0 bg-surface p-0 text-foreground" showCloseButton={false}>
          <SheetTitle className="sr-only">Điều hướng</SheetTitle>
          <Brand />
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
