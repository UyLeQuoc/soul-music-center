/* Đăng nhập: email + mật khẩu, không tự đăng ký (quản trị viên tạo tài khoản). */
import { useState } from "react"
import { Eye, EyeOff, Music2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/auth"

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Music2 className="size-5" aria-hidden />
          </span>
          <h1 className="text-xl font-semibold">Đăng nhập</h1>
          <p className="mt-1 text-sm text-muted">SOUL MUSIC CENTER · Quản lý lớp nhạc</p>
        </div>
        <form
          className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 sm:p-6"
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
  )
}
