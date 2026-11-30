/* Tài khoản (chỉ quản trị viên): tạo tài khoản, đổi vai trò, đặt lại mật khẩu, khoá / mở khoá.
   Không ai tự đăng ký được; Supabase free không gửi email nên mật khẩu ban đầu do quản trị viên đặt và báo trực tiếp. */
import { useState } from "react"
import { KeyRound, Lock, LockOpen, MoreHorizontal, Pencil, Plus, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Badge, Card, CardHeader, Table, Td, Th, Tr } from "@/components/common"
import { ConfirmDialog, FormDialog } from "@/components/form-dialog"
import { useAuth } from "@/lib/auth"
import { byName, initials, vd } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { errorText, supabase } from "@/lib/supabase"
import type { Profile } from "@/lib/types"

async function callAdmin(body: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke("admin-users", { body })
  if (error) {
    // Lỗi do hàm trả về (400/403) nằm trong context.response
    const res = (error as { context?: Response }).context
    if (res && typeof res.json === "function") {
      try {
        const j = await res.json()
        if (j?.error) return String(j.error)
      } catch {
        /* bỏ qua */
      }
    }
    return errorText(error)
  }
  if (data?.error) return String(data.error)
  return null
}

const suggestPassword = () => {
  const a = "abcdefghjkmnpqrstuvwxyz23456789"
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => a[n % a.length]).join("")
}

type Dialog =
  | { kind: "create" }
  | { kind: "edit"; p: Profile }
  | { kind: "password"; p: Profile }
  | { kind: "lock"; p: Profile }
  | null

export default function AccountsPage() {
  const m = useM()
  const { profile: me } = useAuth()
  const [dlg, setDlg] = useState<Dialog>(null)
  const list = [...m.db.profiles].sort((a, b) => Number(b.active) - Number(a.active) || byName({ name: a.full_name || a.email }, { name: b.full_name || b.email }))
  const close = (v: boolean) => !v && setDlg(null)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title="Tài khoản đăng nhập"
          description="Chỉ người có tài khoản mới vào được app. Nhân viên dùng mọi chức năng, xoá thì vào thùng rác; quản trị viên thêm quản lý tài khoản, cài đặt, khôi phục và xoá hẳn."
          actions={
            <Button variant="default" onClick={() => setDlg({ kind: "create" })}>
              <Plus /> Thêm tài khoản
            </Button>
          }
        />
        <Table className="mt-3">
          <thead>
            <tr>
              <Th>Người dùng</Th>
              <Th className="hidden sm:table-cell">Vai trò</Th>
              <Th className="hidden md:table-cell">Ngày tạo</Th>
              <Th className="w-12">
                <span className="sr-only">Thao tác</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <Tr key={p.id} className={p.active ? "" : "opacity-60"}>
                <Td>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium">{initials(p.full_name || p.email)}</span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate font-medium">
                        <span className="truncate">{p.full_name || "Chưa đặt tên"}</span>
                        {p.id === me?.id ? <span className="text-xs font-normal text-muted">(bạn)</span> : null}
                        {!p.active ? <Badge tone="danger">Đã khoá</Badge> : null}
                      </p>
                      <p className="truncate text-xs text-muted">{p.email}</p>
                      <p className="mt-1 sm:hidden">
                        <Badge tone={p.role === "admin" ? "primary" : "neutral"}>{p.role === "admin" ? "Quản trị viên" : "Nhân viên"}</Badge>
                      </p>
                    </div>
                  </div>
                </Td>
                <Td className="hidden sm:table-cell">
                  <Badge tone={p.role === "admin" ? "primary" : "neutral"}>{p.role === "admin" ? "Quản trị viên" : "Nhân viên"}</Badge>
                </Td>
                <Td className="hidden text-muted tabular-nums md:table-cell">{vd(p.created_at.slice(0, 10))}</Td>
                <Td align="right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Thao tác cho ${p.full_name || p.email}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuItem onSelect={() => setDlg({ kind: "edit", p })}>
                        <Pencil /> Sửa thông tin
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setDlg({ kind: "password", p })}>
                        <KeyRound /> Đặt lại mật khẩu
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {p.active ? (
                        <DropdownMenuItem variant="destructive" disabled={p.id === me?.id} onSelect={() => setDlg({ kind: "lock", p })}>
                          <Lock /> Khoá tài khoản
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          onSelect={async () => {
                            const err = await callAdmin({ action: "update", id: p.id, active: true })
                            if (err) toast.error(err)
                            else toast.success("Đã mở khoá tài khoản")
                          }}
                        >
                          <LockOpen /> Mở khoá
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card className="flex items-start gap-3 p-4 sm:p-5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background text-foreground/70">
          <ShieldCheck className="size-4" aria-hidden />
        </span>
        <div className="text-sm text-pretty">
          <p className="font-medium">Dữ liệu không mất khi có người xoá nhầm</p>
          <p className="mt-0.5 text-muted">
            Xoá chỉ chuyển vào Thùng rác, quản trị viên khôi phục được. Mọi lần thêm, sửa, xoá đều ghi vào Lịch sử thay đổi: ai làm, lúc nào, đổi từ gì sang gì.
          </p>
        </div>
      </Card>

      <FormDialog
        open={dlg?.kind === "create"}
        onOpenChange={close}
        title="Thêm tài khoản"
        description="Gửi email và mật khẩu này cho người dùng. Họ đổi mật khẩu sau khi đăng nhập."
        initial={{ full_name: "", email: "", password: suggestPassword(), role: "staff" }}
        fields={[
          { key: "full_name", label: "Họ tên", required: true, placeholder: "Nguyễn Đức Thanh" },
          { key: "email", label: "Email đăng nhập", type: "email", required: true, placeholder: "thanh@soulmusic.vn" },
          { key: "password", label: "Mật khẩu ban đầu", required: true, hint: "Ít nhất 8 ký tự. Đã tạo sẵn một mật khẩu ngẫu nhiên." },
          { key: "role", label: "Vai trò", type: "select", options: [{ value: "staff", label: "Nhân viên" }, { value: "admin", label: "Quản trị viên" }] },
        ]}
        submitLabel="Tạo tài khoản"
        onSubmit={async (v) => {
          const err = await callAdmin({ action: "create", ...v })
          if (err) return err
          toast.success(`Đã tạo tài khoản cho ${v.full_name}`)
        }}
      />

      {dlg?.kind === "edit" ? (
        <FormDialog
          open
          onOpenChange={close}
          title="Sửa thông tin tài khoản"
          initial={{ full_name: dlg.p.full_name, email: dlg.p.email, role: dlg.p.role }}
          fields={[
            { key: "full_name", label: "Họ tên", required: true },
            { key: "email", label: "Email đăng nhập", type: "email", required: true, hint: "Đổi email thì lần sau đăng nhập bằng email mới, mật khẩu giữ nguyên." },
            { key: "role", label: "Vai trò", type: "select", options: [{ value: "staff", label: "Nhân viên" }, { value: "admin", label: "Quản trị viên" }] },
          ]}
          onSubmit={async (v) => {
            const err = await callAdmin({ action: "update", id: dlg.p.id, full_name: v.full_name, role: v.role, ...(v.email !== dlg.p.email ? { email: v.email } : {}) })
            if (err) return err
            toast.success("Đã lưu")
          }}
        />
      ) : null}

      {dlg?.kind === "password" ? (
        <FormDialog
          open
          onOpenChange={close}
          title={`Đặt lại mật khẩu cho ${dlg.p.full_name || dlg.p.email}`}
          description="Báo mật khẩu mới cho người dùng. Mật khẩu cũ hết dùng được ngay."
          initial={{ password: suggestPassword() }}
          fields={[{ key: "password", label: "Mật khẩu mới", required: true, hint: "Ít nhất 8 ký tự" }]}
          submitLabel="Đặt mật khẩu"
          onSubmit={async (v) => {
            const err = await callAdmin({ action: "reset_password", id: dlg.p.id, password: v.password })
            if (err) return err
            toast.success("Đã đặt mật khẩu mới")
          }}
        />
      ) : null}

      {dlg?.kind === "lock" ? (
        <ConfirmDialog
          open
          onOpenChange={close}
          danger
          title={`Khoá tài khoản ${dlg.p.full_name || dlg.p.email}?`}
          description="Người này bị đăng xuất và không đăng nhập lại được cho tới khi được mở khoá. Dữ liệu họ đã nhập vẫn giữ nguyên."
          confirmLabel="Khoá tài khoản"
          onConfirm={async () => {
            const err = await callAdmin({ action: "update", id: dlg.p.id, active: false })
            if (err) toast.error(err)
            else toast.success("Đã khoá tài khoản")
          }}
        />
      ) : null}
    </div>
  )
}

