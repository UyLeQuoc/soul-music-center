/* Cài đặt (quản trị viên): thông tin in trên phiếu, QR chuyển khoản, quy tắc GV đi trễ, sao lưu / khôi phục. */
import { useRef, useState, type ReactNode } from "react"
import { Download, Upload } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Card, CardHeader } from "@/components/common"
import { ConfirmDialog, FieldControl, type Field } from "@/components/form-dialog"
import { useMutations } from "@/lib/data"
import { live, peopleOptions, qrUrl } from "@/lib/domain"
import { clean, today } from "@/lib/format"
import { IMPORT_ORDER, fromLegacy, toLegacy, type LegacyImport } from "@/lib/legacy"
import { useM } from "@/lib/model-context"
import { errorText } from "@/lib/supabase"
import type { Settings } from "@/lib/types"

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="grid grid-cols-1 gap-x-3 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">{children}</div>
    </Card>
  )
}

export default function SettingsPage() {
  const m = useM()
  const mut = useMutations()
  const [v, setV] = useState<Settings>(m.settings)
  const [busy, setBusy] = useState(false)
  const dirty = JSON.stringify(v) !== JSON.stringify(m.settings)
  const field = (f: Field & { key: keyof Settings }, full = false) => (
    <div key={f.key} className={full ? "flex min-w-0 flex-col gap-1.5 sm:col-span-2" : "flex min-w-0 flex-col gap-1.5"}>
      <Label htmlFor={`s-${f.key}`}>{f.label}</Label>
      <FieldControl f={f} id={`s-${f.key}`} value={v[f.key]} set={(x) => setV((o) => ({ ...o, [f.key]: x }))} />
      {f.hint ? <p className="text-xs text-pretty text-muted">{f.hint}</p> : null}
    </div>
  )

  /* ---- Sao lưu / khôi phục ---- */
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ name: string; data: LegacyImport } | null>(null)
  const download = () => {
    const blob = new Blob([JSON.stringify(toLegacy(m.db))], { type: "application/json" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `lop-nhac-${today()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const restore = async () => {
    if (!pending) return
    const d = pending.data
    const keys: Record<string, string> = { attendance_sessions: "session_date,class_id", staff_rates: "staff_id", attendance_marks: "session_date,class_id,student_id" }
    try {
      await mut.saveSettings(d.settings, "")
      for (const [table, k] of IMPORT_ORDER) {
        const rows = d[k] as unknown as Record<string, unknown>[]
        if (rows.length) await mut.bulkUpsert(table, rows, keys[table])
      }
      toast.success("Đã khôi phục dữ liệu từ file")
    } catch (e) {
      toast.error(errorText(e))
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Section title="Thông tin in trên phiếu" description="Hiện trên phiếu báo học phí và biên lai.">
        {field({ key: "center_name", label: "Tên trung tâm" }, true)}
        {field({ key: "address", label: "Địa chỉ" }, true)}
        {field({ key: "default_maker", label: "Người lập phiếu mặc định", type: "select", allowEmpty: "Người đang đăng nhập", options: peopleOptions(m, false, v.default_maker), hint: "Để trống thì lấy tên người đang đăng nhập." }, true)}
      </Section>

      <Section title="QR chuyển khoản" description="Mã QR VietQR trên phiếu báo tự điền số tiền và nội dung chuyển khoản.">
        {field({ key: "bank_code", label: "Mã ngân hàng", placeholder: "MB, VCB, TCB…" })}
        {field({ key: "bank_account", label: "Số tài khoản" })}
        {field({ key: "bank_holder", label: "Tên chủ tài khoản", hint: "Viết hoa không dấu như trên thẻ." }, true)}
        {v.bank_account ? (
          <div className="flex items-center gap-4 sm:col-span-2">
            <img src={qrUrl(v, 0, "HP TEN HOC VIEN")} alt="QR chuyển khoản xem trước" className="size-28 rounded-lg border border-border bg-white object-contain" />
            <p className="text-sm text-pretty text-muted">Xem trước mã QR. Quét thử bằng app ngân hàng để chắc số tài khoản đúng.</p>
          </div>
        ) : null}
      </Section>

      <Section title="Giáo viên đi trễ" description="Trễ quá số phút miễn trừ thì trừ = phút trễ × lương giờ ÷ 60 × hệ số.">
        {field({ key: "late_grace_min", label: "Miễn trừ nếu trễ không quá (phút)", type: "number" })}
        {field({ key: "late_penalty_pct", label: "Hệ số trừ (%)", type: "number", hint: "100% = trừ đúng phần lương của số phút trễ." })}
      </Section>

      <div className="sticky bottom-20 z-10 flex items-center justify-end gap-2 rounded-xl border border-border bg-surface p-3 lg:bottom-4">
        <span className="mr-auto text-sm text-muted">{dirty ? "Có thay đổi chưa lưu" : "Đã lưu"}</span>
        <Button variant="outline" disabled={!dirty} onClick={() => setV(m.settings)}>
          Bỏ thay đổi
        </Button>
        <Button
          variant="default"
          disabled={!dirty}
          isLoading={busy}
          onClick={async () => {
            setBusy(true)
            try {
              const { id: _id, updated_at: _u, ...rest } = v
              await mut.saveSettings({
                ...rest,
                center_name: clean(rest.center_name),
                address: clean(rest.address),
                bank_code: clean(rest.bank_code).toUpperCase(),
                bank_account: clean(rest.bank_account).replace(/\s/g, ""),
                bank_holder: clean(rest.bank_holder),
                late_grace_min: Number(rest.late_grace_min) || 0,
                late_penalty_pct: Number(rest.late_penalty_pct) || 0,
              })
            } finally {
              setBusy(false)
            }
          }}
        >
          Lưu cài đặt
        </Button>
      </div>

      <Card>
        <CardHeader
          title="Sao lưu và khôi phục"
          description="Dữ liệu nằm trên database online, máy nào đăng nhập cũng thấy. Có thể tải thêm một file sao lưu cất riêng; file này mở được bằng app HTML cũ."
        />
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:p-5">
          <Button onClick={download}>
            <Download /> Tải file sao lưu
          </Button>
          <Button onClick={() => fileRef.current?.click()}>
            <Upload /> Khôi phục từ file
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              if (!f) return
              try {
                setPending({ name: f.name, data: fromLegacy(JSON.parse(await f.text())) })
              } catch {
                toast.error("File không hợp lệ: cần file sao lưu .json của app")
              }
            }}
          />
        </div>
        <p className="border-t border-border px-4 py-3 text-xs text-pretty text-muted sm:px-5">
          Hiện có {live(m.db.students).length} học viên, {live(m.db.classes).length} buổi học/tuần, {m.db.marks.length} lượt điểm danh, {live(m.db.invoices).length} phiếu học phí.
        </p>
      </Card>

      {pending ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setPending(null)}
          title={`Khôi phục từ ${pending.name}?`}
          description={
            <>
              File có {pending.data.students.length} học viên, {pending.data.teachers.length} giáo viên, {pending.data.classes.length} buổi học, {pending.data.marks.length} lượt điểm danh,{" "}
              {pending.data.invoices.length} phiếu học phí, {pending.data.leads.length} tiềm năng. Dòng trùng mã sẽ được ghi đè bằng bản trong file; dòng chỉ có trên database thì giữ nguyên.
              {pending.data.skipped.length ? ` Bỏ qua ${pending.data.skipped.length} mục trỏ tới dữ liệu đã xoá.` : ""}
            </>
          }
          confirmLabel="Khôi phục"
          onConfirm={restore}
        />
      ) : null}
    </div>
  )
}
