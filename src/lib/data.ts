/* Lớp dữ liệu: nạp toàn bộ bảng (dữ liệu nhỏ), nghe realtime để mọi máy thấy thay đổi ngay,
   ghi lạc quan (cập nhật màn hình trước, lỗi thì nạp lại và báo). */
import { useEffect, useMemo } from "react"
import { useQueries, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { buildModel, type Model } from "./domain"
import { errorText, supabase } from "./supabase"
import type { AttendanceMark, AttendanceSession, Db, MarkStatus, Settings, SoftTable } from "./types"

type Row = Record<string, unknown>

export const TABLES = {
  settings: "settings",
  teachers: "teachers",
  staff: "staff",
  leads: "leads",
  students: "students",
  classes: "classes",
  sessions: "attendance_sessions",
  marks: "attendance_marks",
  invoices: "invoices",
  extraShifts: "extra_shifts",
  staffShifts: "staff_shifts",
  profiles: "profiles",
  posts: "posts",
  expenses: "expenses",
  staffRates: "staff_rates",
} as const
type DbKey = keyof typeof TABLES
type TableName = (typeof TABLES)[DbKey]
const KEYS = Object.keys(TABLES) as DbKey[]

export const rowKey = (table: string, r: Row): string =>
  table === "staff_rates"
    ? String(r.staff_id)
    : table === "attendance_sessions"
    ? `${r.session_date}|${r.class_id}`
    : table === "attendance_marks"
      ? `${r.session_date}|${r.class_id}|${r.student_id}`
      : String(r.id)

const qk = (table: string) => ["table", table] as const

async function fetchAll(table: string): Promise<Row[]> {
  const out: Row[] = []
  const size = 1000
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase.from(table).select("*").range(from, from + size - 1)
    if (error) throw error
    out.push(...(data as Row[]))
    if (!data || data.length < size) return out
  }
}

function upsertInCache(qc: QueryClient, table: string, rows: Row[]) {
  qc.setQueryData<Row[]>(qk(table), (old) => {
    if (!old) return old
    const map = new Map(old.map((r) => [rowKey(table, r), r]))
    for (const r of rows) {
      const k = rowKey(table, r)
      map.set(k, { ...(map.get(k) ?? {}), ...r })
    }
    return [...map.values()]
  })
}
function removeFromCache(qc: QueryClient, table: string, keys: string[]) {
  const ks = new Set(keys)
  qc.setQueryData<Row[]>(qk(table), (old) => old?.filter((r) => !ks.has(rowKey(table, r))))
}

/** Nạp dữ liệu + realtime. Trả về Model đã tính sẵn (buổi còn lại, tra cứu theo id…). */
export function useModel(): { model: Model | null; isLoading: boolean; error: unknown } {
  const qc = useQueryClient()
  const results = useQueries({
    queries: KEYS.map((k) => ({ queryKey: qk(TABLES[k]), queryFn: () => fetchAll(TABLES[k]), staleTime: 60_000 })),
  })
  const isLoading = results.some((r) => r.isLoading)
  const error = results.find((r) => r.error)?.error ?? null
  const datas = results.map((r) => r.data)

  useEffect(() => {
    const ch = supabase.channel("db-changes")
    for (const k of KEYS) {
      const table = TABLES[k]
      ch.on("postgres_changes", { event: "*", schema: "public", table }, (p) => {
        if (p.eventType === "DELETE") removeFromCache(qc, table, [rowKey(table, p.old as Row)])
        else upsertInCache(qc, table, [p.new as Row])
      })
    }
    ch.subscribe((status) => {
      // Kết nối lại sau khi rớt mạng: nạp lại để không lỡ thay đổi trong lúc mất kết nối.
      if (status === "SUBSCRIBED") for (const k of KEYS) qc.invalidateQueries({ queryKey: qk(TABLES[k]) })
    })
    return () => {
      supabase.removeChannel(ch)
    }
  }, [qc])

  const model = useMemo(() => {
    if (datas.some((d) => !d)) return null
    const db = Object.fromEntries(KEYS.map((k, i) => [k, datas[i]])) as unknown as Db
    db.settings = ((datas[0] as Row[])[0] ?? { id: 1 }) as unknown as Settings
    return buildModel(db)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, datas)

  return { model, isLoading, error }
}

/* ============ GHI ============ */
async function run<T>(qc: QueryClient, table: string, p: PromiseLike<{ data: T; error: unknown }>, ok?: string) {
  const { data, error } = await p
  if (error) {
    toast.error(errorText(error))
    qc.invalidateQueries({ queryKey: qk(table) })
    throw error
  }
  if (ok) toast.success(ok)
  return data
}

export function useMutations() {
  const qc = useQueryClient()
  return useMemo(() => {
    const uid = async () => (await supabase.auth.getSession()).data.session?.user.id ?? null

    /** Thêm hoặc sửa một dòng có id. Không có id thì tạo mới. */
    const save = async <T extends Row>(table: SoftTable, row: T, ok?: string): Promise<T> => {
      const r = { ...row } as Row
      if (!r.id) r.id = crypto.randomUUID()
      upsertInCache(qc, table, [r])
      const data = await run(qc, table, supabase.from(table).upsert(r).select().single(), ok)
      upsertInCache(qc, table, [data as Row])
      return data as T
    }
    const patch = async (table: SoftTable, id: string, changes: Row, ok?: string) => {
      upsertInCache(qc, table, [{ id, ...changes }])
      await run(qc, table, supabase.from(table).update(changes).eq("id", id), ok)
    }
    /** Xoá = chuyển vào thùng rác. Quản trị viên khôi phục được. */
    const trash = async (table: SoftTable, id: string, label = "mục") => {
      const changes = { deleted_at: new Date().toISOString(), deleted_by: await uid() }
      upsertInCache(qc, table, [{ id, ...changes }])
      await run(qc, table, supabase.from(table).update(changes).eq("id", id))
      toast.success(`Đã chuyển ${label} vào thùng rác`, {
        action: { label: "Hoàn tác", onClick: () => void restore(table, id, true) },
      })
    }
    const restore = async (table: SoftTable, id: string, quiet = false) => {
      upsertInCache(qc, table, [{ id, deleted_at: null, deleted_by: null }])
      await run(qc, table, supabase.from(table).update({ deleted_at: null, deleted_by: null }).eq("id", id), quiet ? undefined : "Đã khôi phục")
    }
    const purge = async (table: SoftTable, id: string) => {
      removeFromCache(qc, table, [id])
      await run(qc, table, supabase.from(table).delete().eq("id", id), "Đã xoá hẳn")
    }
    const saveSettings = async (changes: Partial<Settings>, ok = "Đã lưu cài đặt") => {
      upsertInCache(qc, "settings", [{ id: 1, ...changes }])
      await run(qc, "settings", supabase.from("settings").update(changes).eq("id", 1), ok)
    }

    /* ---- Điểm danh ---- */
    const setMark = async (date: string, classId: string, studentId: string, status: MarkStatus | null) => {
      const key = { session_date: date, class_id: classId, student_id: studentId }
      if (!status) {
        removeFromCache(qc, "attendance_marks", [rowKey("attendance_marks", key)])
        await run(qc, "attendance_marks", supabase.from("attendance_marks").delete().match(key))
        return
      }
      const r: AttendanceMark = { ...key, status }
      upsertInCache(qc, "attendance_marks", [r as unknown as Row])
      await run(qc, "attendance_marks", supabase.from("attendance_marks").upsert(r))
    }
    const setMarks = async (date: string, classId: string, studentIds: string[], status: MarkStatus) => {
      const rows = studentIds.map((student_id) => ({ session_date: date, class_id: classId, student_id, status }))
      if (!rows.length) return
      upsertInCache(qc, "attendance_marks", rows)
      await run(qc, "attendance_marks", supabase.from("attendance_marks").upsert(rows))
    }
    /** Sửa buổi học (GV dạy thay, trạng thái GV, giờ đến). Buổi trở về mặc định thì xoá dòng. */
    const setSession = async (
      date: string,
      classId: string,
      defaultTeacher: string | null,
      current: AttendanceSession | undefined,
      changes: Partial<Pick<AttendanceSession, "teacher_id" | "teacher_status" | "arrival_time">>,
    ) => {
      const next = {
        session_date: date,
        class_id: classId,
        teacher_id: current?.teacher_id ?? defaultTeacher,
        teacher_status: current?.teacher_status ?? "",
        arrival_time: current?.arrival_time ?? "",
        meta: current?.meta ?? {},
        ...changes,
      }
      const k = { session_date: date, class_id: classId }
      const isDefault =
        (next.teacher_id ?? null) === (defaultTeacher ?? null) && !next.teacher_status && !next.arrival_time && !Object.keys(next.meta).length
      if (isDefault) {
        if (!current) return
        removeFromCache(qc, "attendance_sessions", [rowKey("attendance_sessions", k)])
        await run(qc, "attendance_sessions", supabase.from("attendance_sessions").delete().match(k))
        return
      }
      upsertInCache(qc, "attendance_sessions", [next as Row])
      await run(qc, "attendance_sessions", supabase.from("attendance_sessions").upsert(next))
    }

    /** Ghi hàng loạt (khôi phục từ file). */
    const bulkUpsert = async (table: TableName, rows: Row[], onConflict?: string) => {
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await supabase.from(table).upsert(rows.slice(i, i + 500), onConflict ? { onConflict } : undefined)
        if (error) throw error
      }
      await qc.invalidateQueries({ queryKey: qk(table) })
    }

    /** Lương/giờ nhân viên (chỉ quản trị viên). */
    const setStaffRate = async (staffId: string, hourly_rate: number) => {
      const r = { staff_id: staffId, hourly_rate }
      upsertInCache(qc, "staff_rates", [r])
      await run(qc, "staff_rates", supabase.from("staff_rates").upsert(r), "Đã lưu lương/giờ")
    }

    return { save, patch, trash, restore, purge, saveSettings, setMark, setMarks, setSession, bulkUpsert, setStaffRate }
  }, [qc])
}
