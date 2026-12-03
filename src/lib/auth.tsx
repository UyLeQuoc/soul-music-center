/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { Session } from "@supabase/supabase-js"
import { canRoleSee } from "@/app/nav"
import { errorText, supabase } from "./supabase"
import type { Profile, Role } from "./types"

interface AuthState {
  session: Session | null
  profile: Profile | null
  role: Role | null
  loading: boolean
  /** Quản trị viên tối cao (mọi chi nhánh, quản lý Chi nhánh và tài khoản quản trị) */
  isSuperAdmin: boolean
  /** Toàn quyền trong chi nhánh đang xem (admin hoặc branch_admin) */
  isAdmin: boolean
  isBranchAdmin: boolean
  isManager: boolean
  isTeacher: boolean
  canSee: (path: string) => boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      if (!s) {
        setProfile(null)
        qc.clear()
        setLoading(false)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [qc])

  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    let alive = true
    supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single()
      .then(({ data }) => {
        if (!alive) return
        if (!data || !data.active) {
          void supabase.auth.signOut()
          setProfile(null)
        } else setProfile(data as Profile)
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [userId])

  const role: Role | null = profile?.role ?? null
  const canSee = useCallback((path: string) => canRoleSee(role, path), [role])

  const value: AuthState = {
    session,
    profile,
    role,
    loading,
    isSuperAdmin: role === "admin",
    isAdmin: role === "admin" || role === "branch_admin",
    isBranchAdmin: role === "branch_admin",
    isManager: role === "manager",
    isTeacher: role === "teacher",
    canSee,
    signIn: async (email, password) => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      return error ? errorText(error) : null
    },
    signOut: async () => {
      await supabase.auth.signOut()
      qc.clear()
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useAuth ngoài AuthProvider")
  return v
}

/** Tên hiển thị của người đang dùng: dùng làm "Người lập phiếu", "Người thu" mặc định. */
export const displayName = (p: Profile | null) => (p ? p.full_name || p.email.split("@")[0] : "")
