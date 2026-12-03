/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
import {
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  GraduationCap,
  History,
  IdCard,
  Landmark,
  Building2,
  Megaphone,
  LayoutDashboard,
  Receipt,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react"
import type { Role } from "@/lib/types"

/** Các vai trò mặc định được vào mục không khai báo `roles` (không gồm giáo viên). */
export const DEFAULT_ROLES: Role[] = ["admin", "branch_admin", "manager", "staff"]

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Vai trò được xem trang này; bỏ trống = admin, manager, staff (không gồm teacher). */
  roles?: Role[]
}
export interface NavGroup {
  label?: string
  items: NavItem[]
}

/** Gom theo việc (skill ux-easy-to-use, nguyên tắc 11): việc hằng ngày ở trên cùng, trang quản trị ít dùng ở cuối.
    Lịch sử thay đổi và Thùng rác mở từ Cài đặt (vẫn giữ route để link thẳng). */
export const NAV: NavGroup[] = [
  {
    items: [
      { to: "/", label: "Tổng quan", icon: LayoutDashboard },
      { to: "/diem-danh", label: "Điểm danh", icon: ClipboardCheck },
      { to: "/lich-hoc", label: "Lịch học", icon: CalendarDays, roles: ["admin", "branch_admin", "manager", "staff", "teacher"] },
      { to: "/hoc-phi", label: "Học phí", icon: Receipt },
    ],
  },
  {
    label: "Học viên & khách",
    items: [
      { to: "/hoc-vien", label: "Học viên", icon: Users },
      { to: "/tiem-nang", label: "Tiềm năng", icon: UserPlus },
      { to: "/marketing", label: "Marketing", icon: Megaphone },
    ],
  },
  {
    label: "Nhân sự",
    items: [
      { to: "/giao-vien", label: "Giáo viên", icon: GraduationCap, roles: ["admin", "branch_admin", "manager", "staff", "teacher"] },
      { to: "/nhan-vien", label: "Nhân viên", icon: IdCard },
    ],
  },
  {
    label: "Quản lý",
    items: [
      { to: "/bao-cao", label: "Báo cáo", icon: ChartColumn, roles: ["admin", "branch_admin", "manager"] },
      { to: "/tai-chinh", label: "Tài chính", icon: Landmark, roles: ["admin", "branch_admin"] },
      { to: "/chi-nhanh", label: "Chi nhánh", icon: Building2, roles: ["admin"] },
      { to: "/tai-khoan", label: "Tài khoản", icon: ShieldCheck, roles: ["admin", "branch_admin"] },
      { to: "/cai-dat", label: "Cài đặt", icon: Settings, roles: ["admin", "branch_admin"] },
    ],
  },
]

/** Trang không nằm trên menu nhưng vẫn có tên (header, tìm nhanh). */
export const HIDDEN_ITEMS: NavItem[] = [
  { to: "/lich-su", label: "Lịch sử thay đổi", icon: History, roles: ["admin", "branch_admin"] },
  { to: "/thung-rac", label: "Thùng rác", icon: Trash2, roles: ["admin", "branch_admin"] },
]

export const ALL_ITEMS = [...NAV.flatMap((g) => g.items), ...HIDDEN_ITEMS]
/** Thanh dưới trên điện thoại: 4 mục dùng nhiều + "Thêm". */
export const MOBILE_TABS = ["/", "/diem-danh", "/lich-hoc", "/hoc-phi"]
export const TEACHER_MOBILE_TABS = ["/lich-hoc", "/giao-vien"]
export const titleOf = (path: string) => ALL_ITEMS.find((i) => i.to === path)?.label ?? "SOUL MUSIC CENTER"

export function canItemBeSeenBy(item: NavItem, role: Role | null | undefined): boolean {
  if (!role) return false
  return (item.roles ?? DEFAULT_ROLES).includes(role)
}

export function canRoleSee(role: Role | null | undefined, path: string): boolean {
  if (!role) return false
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/"
  const item = ALL_ITEMS.find((i) => i.to === clean)
  if (!item) return role !== "teacher"
  return canItemBeSeenBy(item, role)
}
