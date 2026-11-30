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

/** Gom theo việc (skill ux-easy-to-use, nguyên tắc 11): việc hằng ngày ở trên cùng, trang quản trị ít dùng ở cuối.
    Lịch sử thay đổi và Thùng rác mở từ Cài đặt (vẫn giữ route để link thẳng). */
export const NAV: NavGroup[] = [
  {
    items: [
      { to: "/", label: "Tổng quan", icon: LayoutDashboard },
      { to: "/diem-danh", label: "Điểm danh", icon: ClipboardCheck },
      { to: "/lich-hoc", label: "Lịch học", icon: CalendarDays },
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
      { to: "/giao-vien", label: "Giáo viên", icon: GraduationCap },
      { to: "/nhan-vien", label: "Nhân viên", icon: IdCard },
    ],
  },
  {
    label: "Quản lý",
    items: [
      { to: "/bao-cao", label: "Báo cáo", icon: ChartColumn },
      { to: "/tai-chinh", label: "Tài chính", icon: Landmark, adminOnly: true },
      { to: "/chi-nhanh", label: "Chi nhánh", icon: Building2, adminOnly: true },
      { to: "/tai-khoan", label: "Tài khoản", icon: ShieldCheck, adminOnly: true },
      { to: "/cai-dat", label: "Cài đặt", icon: Settings, adminOnly: true },
    ],
  },
]

/** Trang không nằm trên menu nhưng vẫn có tên (header, tìm nhanh). */
export const HIDDEN_ITEMS: NavItem[] = [
  { to: "/lich-su", label: "Lịch sử thay đổi", icon: History, adminOnly: true },
  { to: "/thung-rac", label: "Thùng rác", icon: Trash2, adminOnly: true },
]

export const ALL_ITEMS = [...NAV.flatMap((g) => g.items), ...HIDDEN_ITEMS]
/** Thanh dưới trên điện thoại: 4 mục dùng nhiều + "Thêm". */
export const MOBILE_TABS = ["/", "/diem-danh", "/lich-hoc", "/hoc-phi"]
export const titleOf = (path: string) => ALL_ITEMS.find((i) => i.to === path)?.label ?? "SOUL MUSIC CENTER"
