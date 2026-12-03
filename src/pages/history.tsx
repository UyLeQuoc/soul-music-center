/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Lịch sử thay đổi (quản trị viên): ai thêm / sửa / xoá gì, lúc nào, đổi từ gì sang gì. */
import { useState } from "react"
import { useInfiniteQuery } from "@tanstack/react-query"
import { History, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge, Card, DateRangePicker, EmptyState, SearchInput } from "@/components/common"
import { useAuth } from "@/lib/auth"
import { useBranch } from "@/lib/branch"
import { matches, shiftDate, today, vd } from "@/lib/format"
import { FIELD_LABEL, HIDDEN_FIELDS, TABLE_LABEL, fieldValue, rowLabel } from "@/lib/labels"
import { useM } from "@/lib/model-context"
import { supabase } from "@/lib/supabase"
import type { AuditEntry } from "@/lib/types"
import { PersonAvatar } from "@/components/person-avatar"

const PAGE = 50
const ACTION: Record<AuditEntry["action"], { label: string; tone: "success" | "neutral" | "danger" | "primary" | "warning" }> = {
  insert: { label: "Thêm", tone: "success" },
  update: { label: "Sửa", tone: "neutral" },
  trash: { label: "Chuyển vào thùng rác", tone: "warning" },
  restore: { label: "Khôi phục", tone: "primary" },
  delete: { label: "Xoá", tone: "danger" },
}

function changes(e: AuditEntry) {
  if (e.action !== "update" || !e.old_data || !e.new_data) return []
  const out: { key: string; from: unknown; to: unknown }[] = []
  for (const k of Object.keys(e.new_data)) {
    if (HIDDEN_FIELDS.has(k)) continue
    if (JSON.stringify(e.old_data[k]) !== JSON.stringify(e.new_data[k])) out.push({ key: k, from: e.old_data[k], to: e.new_data[k] })
  }
  return out
}

export default function HistoryPage() {
  const m = useM()
  const { isSuperAdmin } = useAuth()
  const { branchId } = useBranch()
  const [table, setTable] = useState("all")
  const [actor, setActor] = useState("all")
  const [from, setFrom] = useState(shiftDate(today(), -29))
  const [to, setTo] = useState(today())
  const [search, setSearch] = useState("")
  const q = useInfiniteQuery({
    queryKey: ["audit", branchId, isSuperAdmin, table, actor, from, to],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let req = supabase
        .from("audit_log")
        .select("*")
        .gte("at", `${from}T00:00:00+07:00`)
        .lte("at", `${to}T23:59:59+07:00`)
        .order("at", { ascending: false })
        .range(pageParam, pageParam + PAGE - 1)
      req = isSuperAdmin ? req.or(`branch_id.eq.${branchId},branch_id.is.null`) : req.eq("branch_id", branchId)
      if (table !== "all") req = req.eq("table_name", table)
      if (actor !== "all") req = req.eq("actor_name", actor)
      const { data, error } = await req
      if (error) throw error
      return data as AuditEntry[]
    },
    getNextPageParam: (last, all) => (last.length < PAGE ? undefined : all.length * PAGE),
  })
  const all = q.data?.pages.flat() ?? []
  const rows = search ? all.filter((e) => matches(search, e.actor_name, rowLabel(m, e.table_name, e.new_data ?? e.old_data), TABLE_LABEL[e.table_name])) : all
  const people = [...new Set(m.db.profiles.map((p) => p.full_name || p.email).concat(["Hệ thống"]))]
  /** Cùng seed với avatar ở Tài khoản (id hồ sơ) để một người luôn một gương mặt */
  const actorSeed = new Map(m.db.profiles.map((p) => [p.full_name || p.email, p.id]))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Tìm tên học viên, người sửa…" className="lg:w-72" />
        <DateRangePicker
          from={from}
          to={to}
          onChange={(a, b) => {
            setFrom(a)
            setTo(b)
          }}
        />
        <Select value={actor} onValueChange={setActor}>
          <SelectTrigger className="w-full lg:w-52" aria-label="Lọc theo người sửa">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi người</SelectItem>
            {people.map((n) => (
              <SelectItem key={n} value={n}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={table} onValueChange={setTable}>
          <SelectTrigger className="w-full lg:w-52" aria-label="Lọc theo loại dữ liệu">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả dữ liệu</SelectItem>
            {Object.entries(TABLE_LABEL).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" onClick={() => void q.refetch()} className="lg:ml-auto">
          <RefreshCw /> Tải lại
        </Button>
      </div>
      <Card>
        {q.isLoading ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Đang tải lịch sử…</p>
        ) : rows.length ? (
          <ol className="divide-y divide-border">
            {rows.map((e) => {
              const ch = changes(e)
              const a = ACTION[e.action]
              return (
                <li key={e.id} className="flex gap-3 px-4 py-3 sm:px-5">
                  <span className="w-20 shrink-0 pt-0.5 text-xs text-muted tabular-nums">
                    {vd(e.at.slice(0, 10)).slice(0, 5)}
                    <span className="block">{new Date(e.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="inline-flex items-center gap-2 font-medium">
                        <PersonAvatar name={e.actor_name || "Hệ thống"} seed={actorSeed.get(e.actor_name ?? "") ?? e.actor_name ?? "system"} size={24} />
                        {e.actor_name || "Hệ thống"}
                      </span>
                      <Badge tone={a.tone}>{a.label}</Badge>
                      <span className="text-muted">{TABLE_LABEL[e.table_name] ?? e.table_name}</span>
                      <span className="min-w-0 font-medium break-words">{rowLabel(m, e.table_name, e.new_data ?? e.old_data)}</span>
                    </p>
                    {e.table_name === "attendance_marks" && e.action !== "delete" ? (
                      <p className="mt-1 text-xs text-muted">
                        {e.old_data ? `${fieldValue(m, "status", e.old_data.status)} → ` : ""}
                        {fieldValue(m, "status", e.new_data?.status)}
                      </p>
                    ) : null}
                    {ch.length ? (
                      <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted">
                        {ch.slice(0, 6).map((c) => (
                          <li key={c.key} className="text-pretty">
                            {FIELD_LABEL[c.key] ?? c.key}: <span className="line-through decoration-muted/60">{fieldValue(m, c.key, c.from)}</span> → <span className="text-foreground">{fieldValue(m, c.key, c.to)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <EmptyState icon={History} title={all.length ? "Không có thay đổi nào khớp bộ lọc" : "Chưa có thay đổi nào trong khoảng này"} description="Đổi khoảng ngày, người sửa hoặc loại dữ liệu để xem thêm." />
        )}
        {q.hasNextPage ? (
          <div className="border-t border-border px-4 py-3 text-center sm:px-5">
            <Button onClick={() => void q.fetchNextPage()} isLoading={q.isFetchingNextPage}>
              Xem thêm
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  )
}
