/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
import { lazy } from "react"
import { Route, Routes } from "react-router"
import { AuthProvider, useAuth } from "@/lib/auth"
import { BranchProvider } from "@/lib/branch"
import { ModelProvider } from "@/lib/model-context"
import { LoginPage } from "./login"
import { Shell } from "./shell"

const AccountsPage = lazy(() => import("@/pages/accounts"))
const AttendancePage = lazy(() => import("@/pages/attendance"))
const FeesPage = lazy(() => import("@/pages/fees"))
const HistoryPage = lazy(() => import("@/pages/history"))
const LeadsPage = lazy(() => import("@/pages/leads"))
const MarketingPage = lazy(() => import("@/pages/marketing"))
const FinancePage = lazy(() => import("@/pages/finance"))
const BranchesPage = lazy(() => import("@/pages/branches"))
const OverviewPage = lazy(() => import("@/pages/overview"))
const ReportsPage = lazy(() => import("@/pages/reports"))
const SchedulePage = lazy(() => import("@/pages/schedule"))
const SettingsPage = lazy(() => import("@/pages/settings"))
const StaffPage = lazy(() => import("@/pages/staff"))
const StudentsPage = lazy(() => import("@/pages/students"))
const TeachersPage = lazy(() => import("@/pages/teachers"))
const TrashPage = lazy(() => import("@/pages/trash"))

function Gate() {
  const { session, profile, loading } = useAuth()
  if (loading) return <div className="min-h-dvh bg-background" aria-busy="true" />
  if (!session || !profile) return <LoginPage />
  return (
    <BranchProvider>
    <ModelProvider>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<OverviewPage />} />
          <Route path="diem-danh" element={<AttendancePage />} />
          <Route path="lich-hoc" element={<SchedulePage />} />
          <Route path="hoc-vien" element={<StudentsPage />} />
          <Route path="tiem-nang" element={<LeadsPage />} />
          <Route path="hoc-phi" element={<FeesPage />} />
          <Route path="marketing" element={<MarketingPage />} />
          <Route path="tai-chinh" element={<FinancePage />} />
          <Route path="giao-vien" element={<TeachersPage />} />
          <Route path="nhan-vien" element={<StaffPage />} />
          <Route path="bao-cao" element={<ReportsPage />} />
          <Route path="tai-khoan" element={<AccountsPage />} />
          <Route path="chi-nhanh" element={<BranchesPage />} />
          <Route path="lich-su" element={<HistoryPage />} />
          <Route path="thung-rac" element={<TrashPage />} />
          <Route path="cai-dat" element={<SettingsPage />} />
          <Route path="*" element={<OverviewPage />} />
        </Route>
      </Routes>
    </ModelProvider>
    </BranchProvider>
  )
}

export function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}
