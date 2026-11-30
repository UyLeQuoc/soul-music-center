import {
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  GraduationCap,
  History,
  IdCard,
  Landmark,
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

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  adminOnly?: boolean
}
export interface NavGroup {
  label?: string
  items: NavItem[]
}

export const NAV: NavGroup[] = [
  {
    items: [
      { to: "/", label: "Tổng quan", icon: LayoutDashboard },
      { to: "/diem-danh", label: "Điểm danh", icon: ClipboardCheck },
      { to: "/lich-hoc", label: "Lịch học", icon: CalendarDays },
    ],
  },
  {
    label: "Học viên",
    items: [
      { to: "/hoc-vien", label: "Học viên", icon: Users },
      { to: "/hoc-phi", label: "Học phí", icon: Receipt },
    ],
  },
  {
    label: "Kinh doanh",
    items: [
      { to: "/tiem-nang", label: "Tiềm năng", icon: UserPlus },
      { to: "/marketing", label: "Marketing", icon: Megaphone },
    ],
  },
  {
    label: "Nhân sự",
    items: [
      { to: "/giao-vien", label: "Giáo viên", icon: GraduationCap },
      { to: "/nhan-vien", label: "Nhân viên", icon: IdCard },
    ],
  },
  {
    label: "Báo cáo",
    items: [
      { to: "/bao-cao", label: "Báo cáo", icon: ChartColumn },
      { to: "/tai-chinh", label: "Tài chính", icon: Landmark, adminOnly: true },
    ],
  },
  {
    label: "Quản trị",
    items: [
      { to: "/tai-khoan", label: "Tài khoản", icon: ShieldCheck, adminOnly: true },
      { to: "/lich-su", label: "Lịch sử thay đổi", icon: History, adminOnly: true },
      { to: "/thung-rac", label: "Thùng rác", icon: Trash2, adminOnly: true },
      { to: "/cai-dat", label: "Cài đặt", icon: Settings, adminOnly: true },
    ],
  },
]

export const ALL_ITEMS = NAV.flatMap((g) => g.items)
/** Thanh dưới trên điện thoại: 4 mục dùng nhiều + "Thêm". */
export const MOBILE_TABS = ["/", "/diem-danh", "/lich-hoc", "/hoc-phi"]
export const titleOf = (path: string) => ALL_ITEMS.find((i) => i.to === path)?.label ?? "SOUL MUSIC CENTER"
