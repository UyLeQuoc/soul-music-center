/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Chi nhánh đang làm việc. Mỗi chi nhánh dữ liệu riêng; nhân viên chỉ thấy chi nhánh được giao,
   quản trị viên thấy tất cả và tự tạo chi nhánh mới. Chọn chi nhánh nhớ theo máy (localStorage). */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { supabase } from "./supabase"
import type { Branch } from "./types"

const KEY = "soul.branch"

interface BranchState {
  branches: Branch[]
  branchId: string
  branch: Branch | undefined
  setBranchId: (id: string) => void
  isLoading: boolean
  refresh: () => Promise<void>
}
const Ctx = createContext<BranchState | null>(null)

export function BranchProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ["branches"],
    queryFn: async () => {
      const { data, error } = await supabase.from("branches").select("*").order("sort").order("name")
      if (error) throw error
      return data as Branch[]
    },
  })
  const branches = useMemo(() => (q.data ?? []).filter((b) => b.active), [q.data])
  const [chosen, setChosen] = useState<string>(() => localStorage.getItem(KEY) ?? "")
  const branchId = branches.some((b) => b.id === chosen) ? chosen : (branches[0]?.id ?? "")

  useEffect(() => {
    const ch = supabase
      .channel("branches")
      .on("postgres_changes", { event: "*", schema: "public", table: "branches" }, () => void qc.invalidateQueries({ queryKey: ["branches"] }))
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [qc])

  const value: BranchState = {
    branches,
    branchId,
    branch: branches.find((b) => b.id === branchId),
    setBranchId: (id) => {
      localStorage.setItem(KEY, id)
      setChosen(id)
    },
    isLoading: q.isLoading,
    refresh: async () => {
      await qc.invalidateQueries({ queryKey: ["branches"] })
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useBranch() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useBranch ngoài BranchProvider")
  return v
}
