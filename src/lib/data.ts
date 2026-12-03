/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Lớp dữ liệu: nạp toàn bộ bảng (dữ liệu nhỏ), nghe realtime để mọi máy thấy thay đổi ngay,
   ghi lạc quan (cập nhật màn hình trước, lỗi thì nạp lại và báo). */
import { useEffect, useMemo } from "react"
import { useQueries, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useAuth } from "./auth"
import { useBranch } from "./branch"
import { buildModel, type Model } from "./domain"
import { errorText, supabase } from "./supabase"
import type { AttendanceMark, AttendanceSession, Db, MarkStatus, PayeeAccount, Settings, SoftTable, StaffRate } from "./types"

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
  incomes: "incomes",
  staffRates: "staff_rates",
  commissions: "commissions",
  payeeAccounts: "payee_accounts",
  marketingEvents: "marketing_events",
  schedules: "schedules",
  tasks: "tasks",
  kpis: "kpis",
} as const
/** Bảng dùng chung mọi chi nhánh (không lọc theo branch_id). */
const GLOBAL = new Set<string>(["profiles"])
type DbKey = keyof typeof TABLES
type TableName = (typeof TABLES)[DbKey]
const KEYS = Object.keys(TABLES) as DbKey[]

export const rowKey = (table: string, r: Row): string =>
  table === "settings"
    ? String(r.branch_id)
    : table === "payee_accounts"
    ? `${r.person_type}|${r.person_id}`
    : table === "staff_rates"
    ? String(r.staff_id)
    : table === "attendance_sessions"
    ? `${r.session_date}|${r.class_id}`
    : table === "attendance_marks"
      ? `${r.session_date}|${r.class_id}|${r.student_id}`
      : String(r.id)

const qk = (table: string, branch: string) => ["table", table, GLOBAL.has(table) ? "*" : branch] as const

async function fetchAll(table: string, branch: string): Promise<Row[]> {
  const out: Row[] = []
  const size = 1000
  for (let from = 0; ; from += size) {
    let q = supabase.from(table).select("*")
    if (!GLOBAL.has(table)) q = q.eq("branch_id", branch)
    const { data, error } = await q.range(from, from + size - 1)
    if (error) throw error
    out.push(...(data as Row[]))
    if (!data || data.length < size) return out
  }
}

/** Bảng giáo viên cần nạp (qua load_branch để ẩn cột nhạy cảm). */
const TEACHER_TABLES = new Set<string>(["settings", "teachers", "students", "classes", "attendance_sessions", "attendance_marks", "schedules"])
/** Bảng giáo viên nhận realtime trực tiếp (không có cột nhạy cảm cần rút gọn). */
const TEACHER_LIVE = new Set<string>(["classes", "attendance_marks", "schedules"])

/* Lần nạp đầu của một chi nhánh: một lần gọi RPC load_branch thay cho ~19 truy vấn.
   Kết quả chia cho từng bảng; với giáo viên luôn đi qua load_branch để giữ nguyên rút gọn cột. */
const boot = new Map<string, Promise<Record<string, Row[]>>>()
function bootstrap(scope: string, branch: string) {
  let p = boot.get(scope)
  if (!p) {
    p = (async () => {
      const { data, error } = await supabase.rpc("load_branch", { p_branch: branch })
      if (error) throw error
      return data as Record<string, Row[]>
    })()
    boot.set(scope, p)
    // Hết hạn sau khi dùng: lần nạp lại kế tiếp luôn mới.
    p.finally(() => setTimeout(() => boot.delete(scope), 5000))
  }
  return p
}
async function loadTable(table: string, branch: string, scope: string, isTeacher: boolean): Promise<Row[]> {
  if (isTeacher) {
    if (!TEACHER_TABLES.has(table)) return []
    const all = await bootstrap(scope, branch)
    return all?.[table] ?? []
  }
  if (boot.has(scope) || !loaded.has(scope)) {
    loaded.add(scope)
    try {
      const all = await bootstrap(scope, branch)
      if (all && table in all) return all[table] ?? []
    } catch {
      /* rơi về nạp từng bảng */
    }
  }
  return fetchAll(table, branch)
}
const loaded = new Set<string>()

function upsertInCache(qc: QueryClient, table: string, rows: Row[], branch: string) {
  qc.setQueryData<Row[]>(qk(table, branch), (old) => {
    if (!old) return old
    const map = new Map(old.map((r) => [rowKey(table, r), r]))
    for (const r of rows) {
      const k = rowKey(table, r)
      map.set(k, { ...(map.get(k) ?? {}), ...r })
    }
    return [...map.values()]
  })
}
function removeFromCache(qc: QueryClient, table: string, keys: string[], branch: string) {
  const ks = new Set(keys)
  qc.setQueryData<Row[]>(qk(table, branch), (old) => old?.filter((r) => !ks.has(rowKey(table, r))))
}

/** Nạp dữ liệu + realtime. Trả về Model đã tính sẵn (buổi còn lại, tra cứu theo id…). */
export function useModel(): { model: Model | null; isLoading: boolean; error: unknown } {
  const qc = useQueryClient()
  const { branchId: branch } = useBranch()
  const { profile, isTeacher } = useAuth()
  const scope = `${profile?.id ?? ""}:${branch}`
  const results = useQueries({
    queries: KEYS.map((k) => ({
      queryKey: qk(TABLES[k], branch),
      queryFn: () => loadTable(TABLES[k], branch, scope, isTeacher),
      staleTime: 60_000,
      enabled: !!branch && !!profile,
    })),
  })
  const isLoading = results.some((r) => r.isLoading)
  const error = results.find((r) => r.error)?.error ?? null
  const datas = results.map((r) => r.data)

  useEffect(() => {
    if (!branch || !profile) return
    const ch = supabase.channel(`db-${branch}`)
    const subKeys = isTeacher ? KEYS.filter((k) => TEACHER_LIVE.has(TABLES[k])) : KEYS
    for (const k of subKeys) {
      const table = TABLES[k]
      const filter = GLOBAL.has(table) ? undefined : `branch_id=eq.${branch}`
      ch.on("postgres_changes", { event: "INSERT", schema: "public", table, filter }, (p) => upsertInCache(qc, table, [p.new as Row], branch))
      ch.on("postgres_changes", { event: "UPDATE", schema: "public", table, filter }, (p) => upsertInCache(qc, table, [p.new as Row], branch))
      // DELETE không lọc được theo cột: nhận hết, khoá không có trong cache chi nhánh này thì bỏ qua.
      ch.on("postgres_changes", { event: "DELETE", schema: "public", table }, (p) => removeFromCache(qc, table, [rowKey(table, p.old as Row)], branch))
    }
    if (isTeacher) {
      // Đổi giờ / đổi GV trên buổi học: nạp lại qua load_branch để giữ lọc & rút gọn cột (kể cả lớp mới được phân công dạy thay).
      ch.on("postgres_changes", { event: "*", schema: "public", table: "attendance_sessions", filter: `branch_id=eq.${branch}` }, () => {
        boot.delete(scope)
        for (const t of ["classes", "students", "teachers", "attendance_sessions", "attendance_marks"]) {
          qc.invalidateQueries({ queryKey: qk(t, branch) })
        }
      })
    }
    ch.subscribe((status) => {
      // Kết nối lại sau khi rớt mạng: nạp lại để không lỡ thay đổi trong lúc mất kết nối.
      if (status === "SUBSCRIBED") {
        const refreshKeys = isTeacher ? KEYS.filter((k) => TEACHER_TABLES.has(TABLES[k])) : KEYS
        for (const k of refreshKeys) qc.invalidateQueries({ queryKey: qk(TABLES[k], branch) })
      }
    })
    return () => {
      supabase.removeChannel(ch)
    }
  }, [qc, branch, profile, scope, isTeacher])

  const model = useMemo(() => {
    if (datas.some((d) => !d)) return null
    const db = Object.fromEntries(KEYS.map((k, i) => [k, datas[i]])) as unknown as Db
    db.settings = ((datas[0] as Row[])[0] ?? { branch_id: branch }) as unknown as Settings
    db.branchId = branch
    return buildModel(db)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, datas)

  return { model, isLoading, error }
}

/* ============ GHI ============ */
async function run<T>(qc: QueryClient, table: string, branch: string, p: PromiseLike<{ data: T; error: unknown }>, ok?: string) {
  const { data, error } = await p
  if (error) {
    toast.error(errorText(error))
    qc.invalidateQueries({ queryKey: qk(table, branch) })
    throw error
  }
  if (ok) toast.success(ok)
  return data
}

export function useMutations() {
  const qc = useQueryClient()
  const { branchId: branch } = useBranch()
  return useMemo(() => {
    const up = (table: string, rows: Row[]) => upsertInCache(qc, table, rows, branch)
    const rm = (table: string, keys: string[]) => removeFromCache(qc, table, keys, branch)
    const exec = <T,>(table: string, p: PromiseLike<{ data: T; error: unknown }>, ok?: string) => run(qc, table, branch, p, ok)
    const uid = async () => (await supabase.auth.getSession()).data.session?.user.id ?? null

    /** Thêm hoặc sửa một dòng có id. Không có id thì tạo mới. */
    const save = async <T extends Row>(table: SoftTable, row: T, ok?: string): Promise<T> => {
      const r = { ...row } as Row
      if (!r.id) r.id = crypto.randomUUID()
      if (!r.branch_id) r.branch_id = branch
      up(table, [r])
      const data = await exec(table, supabase.from(table).upsert(r).select().single(), ok)
      up(table, [data as Row])
      return data as T
    }
    const patch = async (table: SoftTable, id: string, changes: Row, ok?: string) => {
      up(table, [{ id, ...changes }])
      await exec(table, supabase.from(table).update(changes).eq("id", id), ok)
    }
    /** Xoá = chuyển vào thùng rác. Quản trị viên khôi phục được. */
    const trash = async (table: SoftTable, id: string, label = "mục") => {
      const changes = { deleted_at: new Date().toISOString(), deleted_by: await uid() }
      up(table, [{ id, ...changes }])
      await exec(table, supabase.from(table).update(changes).eq("id", id))
      toast.success(`Đã chuyển ${label} vào thùng rác`, {
        action: { label: "Hoàn tác", onClick: () => void restore(table, id, true) },
      })
    }
    const restore = async (table: SoftTable, id: string, quiet = false) => {
      up(table, [{ id, deleted_at: null, deleted_by: null }])
      await exec(table, supabase.from(table).update({ deleted_at: null, deleted_by: null }).eq("id", id), quiet ? undefined : "Đã khôi phục")
    }
    const purge = async (table: SoftTable, id: string) => {
      rm(table, [id])
      await exec(table, supabase.from(table).delete().eq("id", id), "Đã xoá hẳn")
    }
    const saveSettings = async (changes: Partial<Settings>, ok = "Đã lưu cài đặt") => {
      const { branch_id: _b, ...rest } = changes as Partial<Settings> & { branch_id?: string }
      up("settings", [{ branch_id: branch, ...rest }])
      await exec("settings", supabase.from("settings").update(rest).eq("branch_id", branch), ok)
    }

    /* ---- Điểm danh ---- */
    const setMark = async (date: string, classId: string, studentId: string, status: MarkStatus | null) => {
      const key = { session_date: date, class_id: classId, student_id: studentId }
      if (!status) {
        rm("attendance_marks", [rowKey("attendance_marks", key)])
        await exec("attendance_marks", supabase.from("attendance_marks").delete().match(key))
        return
      }
      const r: AttendanceMark = { ...key, status, branch_id: branch }
      up("attendance_marks", [r as unknown as Row])
      await exec("attendance_marks", supabase.from("attendance_marks").upsert(r))
    }
    const setMarks = async (date: string, classId: string, studentIds: string[], status: MarkStatus) => {
      const rows = studentIds.map((student_id) => ({ session_date: date, class_id: classId, student_id, status, branch_id: branch }))
      if (!rows.length) return
      up("attendance_marks", rows)
      await exec("attendance_marks", supabase.from("attendance_marks").upsert(rows))
    }
    /** Sửa buổi học (GV dạy thay, trạng thái GV, giờ đến). Buổi trở về mặc định thì xoá dòng. */
    const setSession = async (
      date: string,
      classId: string,
      defaultTeacher: string | null,
      current: AttendanceSession | undefined,
      changes: Partial<Pick<AttendanceSession, "teacher_id" | "teacher_status" | "arrival_time" | "meta">>,
    ) => {
      const next = {
        session_date: date,
        class_id: classId,
        teacher_id: current?.teacher_id ?? defaultTeacher,
        teacher_status: current?.teacher_status ?? "",
        arrival_time: current?.arrival_time ?? "",
        meta: current?.meta ?? {},
        branch_id: branch,
        ...changes,
      }
      const k = { session_date: date, class_id: classId }
      const isDefault =
        (next.teacher_id ?? null) === (defaultTeacher ?? null) && !next.teacher_status && !next.arrival_time && !Object.keys(next.meta).length
      if (isDefault) {
        if (!current) return
        rm("attendance_sessions", [rowKey("attendance_sessions", k)])
        await exec("attendance_sessions", supabase.from("attendance_sessions").delete().match(k))
        return
      }
      up("attendance_sessions", [next as Row])
      await exec("attendance_sessions", supabase.from("attendance_sessions").upsert(next))
    }

    /** Ghi hàng loạt (khôi phục từ file). */
    /** Ghi hàng loạt (khôi phục từ file) vào chi nhánh đang chọn. */
    const bulkUpsert = async (table: TableName, rows: Row[], onConflict?: string) => {
      const withBranch = GLOBAL.has(table) ? rows : rows.map((r) => ({ ...r, branch_id: branch }))
      for (let i = 0; i < withBranch.length; i += 500) {
        const { error } = await supabase.from(table).upsert(withBranch.slice(i, i + 500), onConflict ? { onConflict } : undefined)
        if (error) throw error
      }
      await qc.invalidateQueries({ queryKey: qk(table, branch) })
    }

    /** Lương/giờ, % hoa hồng của nhân viên (chỉ quản trị viên). Truyền số = chỉ đổi lương/giờ. */
    const setStaffRate = async (staffId: string, change: number | Partial<Omit<StaffRate, "staff_id">>, ok = "Đã lưu") => {
      const patchRow = typeof change === "number" ? { hourly_rate: change } : change
      const r = { staff_id: staffId, branch_id: branch, ...patchRow }
      up("staff_rates", [r])
      await exec("staff_rates", supabase.from("staff_rates").upsert(r), ok)
    }
    /** Tài khoản ngân hàng nhận lương của GV / NV (chỉ quản trị viên). */
    const setPayee = async (person_type: PayeeAccount["person_type"], person_id: string, acc: Pick<PayeeAccount, "bank_code" | "account_no" | "holder">) => {
      const r = { person_type, person_id, branch_id: branch, ...acc }
      up("payee_accounts", [r])
      await exec("payee_accounts", supabase.from("payee_accounts").upsert(r), "Đã lưu tài khoản nhận lương")
    }

    return { save, patch, trash, restore, purge, saveSettings, setMark, setMarks, setSession, bulkUpsert, setStaffRate, setPayee }
  }, [qc, branch])
}
