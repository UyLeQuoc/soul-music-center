/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Bảo lưu / nghỉ học (bản v5): đổi trạng thái thì rút khỏi lớp (nhớ lớp và GV), quay lại học thì xếp lại lớp cũ còn chỗ. */
import { useCallback } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/common"
import { FormDialog } from "@/components/form-dialog"
import { useMutations } from "@/lib/data"
import { planStatusChange } from "@/lib/domain"
import { today, vdShort } from "@/lib/format"
import { useM } from "@/lib/model-context"
import type { Student } from "@/lib/types"

/** "Bảo lưu đến dd/mm" · "Hết hạn bảo lưu dd/mm" · "Nghỉ học dd/mm". Học viên đang học thì không hiện gì. */
export function StudentStatusBadge({ s, className }: { s: Pick<Student, "status" | "hold_until" | "status_date">; className?: string }) {
  if (s.status === "hold") {
    const expired = !!s.hold_until && s.hold_until < today()
    return (
      <Badge tone={expired ? "danger" : "warning"} className={className}>
        {expired ? `Hết hạn bảo lưu ${vdShort(s.hold_until)}` : `Bảo lưu đến ${vdShort(s.hold_until)}`}
      </Badge>
    )
  }
  if (s.status === "left") {
    return (
      <Badge tone="neutral" className={className}>
        Nghỉ học{s.status_date ? ` ${vdShort(s.status_date)}` : ""}
      </Badge>
    )
  }
  return null
}

/** Ghi đổi trạng thái: học viên trước, rồi từng lớp bị rút ra / xếp lại. */
export function useApplyStatus() {
  const m = useM()
  const mut = useMutations()
  return useCallback(
    async (s: Student, st: Student["status"], date: string, note: string) => {
      const { patch, classPatches, lost } = planStatusChange(m, s, st, date || today(), note)
      const msg = !st ? `${s.name} đã quay lại học` : st === "hold" ? `Đã bảo lưu ${s.name}` : `Đã chuyển ${s.name} sang nghỉ học`
      await mut.patch("students", s.id, patch as Record<string, unknown>, msg)
      for (const c of classPatches) await mut.patch("classes", c.id, { student_ids: c.student_ids })
      if (lost.length)
        toast.warning("Chưa xếp lại được vì lớp đã đầy", {
          description: `${lost.join("; ")}. Xếp lớp ở Lịch học.`,
          duration: 10000,
        })
    },
    [m, mut],
  )
}

export function StatusDialog({ open, onOpenChange, student }: { open: boolean; onOpenChange: (v: boolean) => void; student: Student | null }) {
  const apply = useApplyStatus()
  if (!student) return null
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Trạng thái · ${student.name}`}
      description="Bảo lưu hoặc nghỉ học thì học viên được rút khỏi lớp; quay lại học thì app tự xếp lại vào lớp cũ nếu còn chỗ."
      initial={{ st: student.status || "active", date: today(), note: student.status_note || "" }}
      fields={[
        {
          key: "st",
          label: "Trạng thái",
          type: "select",
          options: [
            { value: "active", label: "Đang học" },
            { value: "hold", label: "Bảo lưu 1 tháng" },
            { value: "left", label: "Nghỉ học hẳn" },
          ],
        },
        { key: "date", label: "Ngày áp dụng", type: "date", required: true, half: true, hidden: (v) => v.st === "active" },
        { key: "note", label: "Lý do / ghi chú", placeholder: "Đi du lịch, ôn thi, chuyển nhà…" },
      ]}
      submitLabel="Lưu trạng thái"
      onSubmit={async (v) => {
        const st = (v.st === "active" ? "" : v.st) as Student["status"]
        if (st === student.status && !st) return "Học viên đang học rồi"
        await apply(student, st, String(v.date || today()), String(v.note ?? ""))
      }}
    />
  )
}
