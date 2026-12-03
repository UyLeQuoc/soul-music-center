/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Đăng nhập: email + mật khẩu, không tự đăng ký (quản trị viên tạo tài khoản).
   Bên trái là nền lụa đỏ + logo vàng kim của SOUL; điện thoại thì dải lụa ở trên. */
import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import ShinyText from "@/components/ShinyText"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/auth"

function BrandPanel({ compact }: { compact?: boolean }) {
  return (
    <div
      className={
        compact
          ? "relative flex h-40 items-center justify-center overflow-hidden bg-[#5a0000] lg:hidden"
          : "relative hidden overflow-hidden bg-[#5a0000] lg:flex lg:flex-1 lg:flex-col lg:items-center lg:justify-center"
      }
    >
      <img src="/brand/satin.jpg" alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/45" aria-hidden />
      <div className="relative flex flex-col items-center px-8 text-center">
        <img src="/brand/logo-gold.png" alt="SOUL Music Center" className={compact ? "h-14 w-auto" : "h-24 w-auto xl:h-28"} draggable={false} />
        {!compact ? (
          <>
            <ShinyText
              text="Piano · Guitar · Ukulele · Drum · Thanh nhạc"
              color="#e8cf8f"
              shineColor="#fff6dc"
              speed={3.2}
              delay={2.5}
              className="mt-8 text-sm font-medium tracking-[0.18em] text-[#e8cf8f] uppercase"
            />
            <p className="mt-3 max-w-sm text-sm text-pretty text-white/70">Quản lý lớp học, điểm danh, học phí và tài chính của trung tâm ở một nơi.</p>
          </>
        ) : null}
      </div>
    </div>
  )
}

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
      <BrandPanel compact />
      <BrandPanel />
      <div className="flex flex-1 items-start justify-center px-4 py-10 lg:max-w-xl lg:items-center lg:bg-surface lg:px-12">
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <h1 className="text-xl font-semibold">Đăng nhập</h1>
            <p className="mt-1 text-sm text-muted">Dùng tài khoản quản trị viên tạo cho bạn.</p>
          </div>
          <form
            className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 sm:p-6 lg:border-0 lg:p-0"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!email || !password) {
                setError("Nhập email và mật khẩu")
                return
              }
              setBusy(true)
              setError((await signIn(email, password)) ?? "")
              setBusy(false)
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="username" placeholder="ten@soulmusic.vn" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error || undefined} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">Mật khẩu</Label>
              <div className="relative">
                <Input id="password" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" aria-invalid={!!error || undefined} />
                <button type="button" onClick={() => setShow(!show)} className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted hover:text-foreground" aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            {error ? <p className="text-sm text-[var(--error-text)]">{error}</p> : null}
            <Button type="submit" variant="default" isLoading={busy} className="w-full">
              Đăng nhập
            </Button>
            <p className="text-center text-xs text-pretty text-muted">Quên mật khẩu? Nhờ quản trị viên đặt lại trong mục Tài khoản.</p>
          </form>
        </div>
      </div>
    </div>
  )
}
