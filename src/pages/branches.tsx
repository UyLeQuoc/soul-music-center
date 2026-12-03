/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Chi nhánh (quản trị viên): mỗi chi nhánh dữ liệu riêng, cùng giao diện. Tạo chi nhánh mới là có ngay
   một bộ dữ liệu trống (học viên, lớp, học phí…); cài đặt in phiếu và QR sao chép từ chi nhánh đang xem. */
import { useEffect, useState } from "react"
import { ArrowRightLeft, Building2, Pencil, Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge, Card, CardHeader } from "@/components/common"
import { FormDialog } from "@/components/form-dialog"
import { useBranch } from "@/lib/branch"
import { clean } from "@/lib/format"
import { useM } from "@/lib/model-context"
import { errorText, supabase } from "@/lib/supabase"
import type { Branch } from "@/lib/types"

export default function BranchesPage() {
  const m = useM()
  const { branches, branchId, setBranchId, refresh } = useBranch()
  const [dlg, setDlg] = useState<{ edit?: Branch } | null>(null)
  const [counts, setCounts] = useState<Record<string, { students: number; classes: number }>>({})

  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from("students").select("branch_id").is("deleted_at", null).eq("status", ""),
      supabase.from("classes").select("branch_id").is("deleted_at", null),
    ]).then(([s, c]) => {
      if (!alive) return
      const o: Record<string, { students: number; classes: number }> = {}
      for (const r of (s.data ?? []) as { branch_id: string }[]) (o[r.branch_id] ??= { students: 0, classes: 0 }).students++
      for (const r of (c.data ?? []) as { branch_id: string }[]) (o[r.branch_id] ??= { students: 0, classes: 0 }).classes++
      setCounts(o)
    })
    return () => {
      alive = false
    }
  }, [branches.length])

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <Card>
        <CardHeader icon={Building2}
          title="Chi nhánh"
          description="Mỗi chi nhánh có dữ liệu riêng: học viên, lớp, điểm danh, học phí, tài chính. Giao diện giống nhau. Nhân viên chỉ thấy chi nhánh được giao ở mục Tài khoản."
          actions={
            <Button variant="default" onClick={() => setDlg({})}>
              <Plus /> Thêm chi nhánh
            </Button>
          }
        />
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {branches.map((b) => {
            const c = counts[b.id]
            const current = b.id === branchId
            return (
              <li key={b.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                  <Building2 className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {b.name}
                    {current ? <Badge tone="primary">Đang xem</Badge> : null}
                  </p>
                  <p className="text-sm text-pretty text-muted">{b.address || "Chưa có địa chỉ"}</p>
                  <p className="mt-0.5 text-xs text-muted tabular-nums">{c ? `${c.students} học viên đang học · ${c.classes} buổi học/tuần` : "…"}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {!current ? (
                    <Button onClick={() => setBranchId(b.id)}>
                      <ArrowRightLeft /> Chuyển sang
                    </Button>
                  ) : null}
                  <Button variant="ghost" size="icon" aria-label={`Sửa ${b.name}`} onClick={() => setDlg({ edit: b })}>
                    <Pencil />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      </Card>

      <FormDialog
        open={!!dlg}
        onOpenChange={(v) => !v && setDlg(null)}
        title={dlg?.edit ? `Sửa ${dlg.edit.name}` : "Thêm chi nhánh"}
        description={dlg?.edit ? undefined : "Chi nhánh mới có dữ liệu trống. Tên trung tâm, tài khoản ngân hàng cho QR và quy tắc đi trễ được sao chép từ chi nhánh đang xem, sửa lại ở Cài đặt sau."}
        initial={{ name: dlg?.edit?.name ?? `Chi nhánh ${branches.length + 1}`, address: dlg?.edit?.address ?? "" }}
        fields={[
          { key: "name", label: "Tên chi nhánh", required: true, placeholder: "Chi nhánh Quận 7" },
          { key: "address", label: "Địa chỉ", placeholder: "38 Đường D4, Jamona City, Quận 7" },
        ]}
        submitLabel={dlg?.edit ? "Lưu" : "Tạo chi nhánh"}
        onSubmit={async (v) => {
          const name = clean(v.name)
          const address = clean(v.address)
          if (dlg?.edit) {
            const { error } = await supabase.from("branches").update({ name, address }).eq("id", dlg.edit.id)
            if (error) return errorText(error)
            await refresh()
            toast.success("Đã lưu chi nhánh")
            return
          }
          const id = `cn${Date.now().toString(36)}`
          const { error } = await supabase.from("branches").insert({ id, name, address, sort: branches.length + 1 })
          if (error) return errorText(error)
          const { branch_id: _b, updated_at: _u, ...copy } = m.settings as unknown as Record<string, unknown>
          delete copy.created_at
          delete copy.created_by
          delete copy.updated_by
          const { error: se } = await supabase.from("settings").insert({ ...copy, branch_id: id, address: address || "" })
          if (se) return errorText(se)
          await refresh()
          toast.success(`Đã tạo ${name}`, { action: { label: "Chuyển sang", onClick: () => setBranchId(id) } })
        }}
      />
    </div>
  )
}
