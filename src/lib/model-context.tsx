/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
import { createContext, useContext, type ReactNode } from "react"
import type { Model } from "./domain"
import { useModel } from "./data"

interface ModelState {
  model: Model | null
  isLoading: boolean
  error: unknown
}
const Ctx = createContext<ModelState | null>(null)

export function ModelProvider({ children }: { children: ReactNode }) {
  const state = useModel()
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>
}

export function useModelState() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useModelState ngoài ModelProvider")
  return v
}

/** Dùng trong các trang: khung app chỉ render trang khi dữ liệu đã nạp xong. */
export function useM(): Model {
  const { model } = useModelState()
  if (!model) throw new Error("Dữ liệu chưa nạp xong")
  return model
}
