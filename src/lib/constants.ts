/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
export const SUBJECTS = [
  "Piano nhóm",
  "Piano 1/1",
  "Guitar nhóm",
  "Guitar 1/1",
  "CLB Piano",
  "Trải nghiệm",
  "Drum 1/1",
  "Drum nhóm",
  "Vocal nhóm",
  "Vocal 1/1",
  "Ukulele nhóm",
  "Ukulele 1/1",
  "Khác",
]

export const LEVELS = ["Basics", "Nâng cao 1", "Nâng cao 2", "Nâng cao 3", "Nâng cao 4", "Nâng cao 5"]
export const ROOMS = ["Trong", "Sảnh", "Tại nhà"]
export const STAFF_ROLES = ["Quản lý", "Lễ tân"]
export const SHIFTS: Record<string, [string, string]> = {
  Sáng: ["08:00", "12:00"],
  Chiều: ["13:00", "17:00"],
  Tối: ["17:00", "21:00"],
}
export const LEAD_STATUSES = ["Chưa phản hồi", "Đang tư vấn", "Thành công", "Không thành công"]
export const PAY_METHODS = ["Chuyển khoản", "Tiền mặt"]
/** Lớp nhóm tối đa 4 học viên, lớp 1/1 đúng 1. */
export const MAX_GROUP = 4

/** Mã môn trong mã học viên và nội dung chuyển khoản. */
export const SUBJECT_CODE: Record<string, string> = {
  "Piano 1/1": "P1",
  "Piano nhóm": "PN",
  "Guitar 1/1": "G1",
  "Guitar nhóm": "GN",
  "CLB Piano": "CLB",
  "Trải nghiệm": "TN",
  "Drum 1/1": "D1",
  "Drum nhóm": "DN",
  "Vocal nhóm": "VN",
  "Vocal 1/1": "V1",
  "Ukulele nhóm": "UN",
  "Ukulele 1/1": "U1",
  Khác: "K",
}

/** Sắc theo nhạc cụ (Tinted, P17): chỉ cho chấm màu, không cho chữ. */
export const subjectDot = (subject: string) => {
  const s = subject.toLowerCase()
  if (s.includes("piano")) return "bg-cat-1"
  if (s.includes("guitar")) return "bg-cat-2"
  if (s.includes("drum")) return "bg-cat-4"
  if (s.includes("vocal")) return "bg-cat-5"
  if (s.includes("ukulele")) return "bg-cat-6"
  return "bg-muted/50"
}

export const MARK_LABEL = { P: "Có mặt", L: "Phép", A: "Không phép", B: "Học bù" } as const
/** Mã một chữ trong bảng tháng, giữ như sổ cũ: C · P · K · B */
export const MARK_CODE = { P: "C", L: "P", A: "K", B: "B" } as const
export const TEACHER_STATUS_LABEL = { "": "Chưa điểm danh", P: "Có dạy", M: "Dạy bù", A: "Vắng" } as const

/* ===== v5: Marketing, Tài chính, bảo lưu ===== */
export const PLATFORMS = ["Facebook", "TikTok", "Instagram", "Threads", "Zalo", "YouTube", "Google", "Website"]
export const POST_PLATFORMS = [...PLATFORMS, "Khác"]
/** Nguồn khách / học viên biết đến trung tâm */
export const SOURCES = [...PLATFORMS, "Sự kiện", "Giới thiệu", "Vãng lai", "Khác"]
export const POST_FORMATS = ["Video ngắn", "Ảnh", "Bài viết", "Livestream", "Quảng cáo trả phí", "Khác"]
/** Lương nhập tay ở Chi phí: dùng cho các tháng trước khi điểm danh / chấm ca trên app (đồng bộ sổ từ đầu năm). */
export const SALARY_TEACHER = "Lương giáo viên"
export const SALARY_STAFF = "Lương nhân viên"
export const EXPENSE_CATS = [SALARY_TEACHER, SALARY_STAFF, "Mặt bằng", "Điện nước", "Internet / Điện thoại", "Chi tiêu văn phòng", "Marketing", "Sửa chữa / Thiết bị", "Khác"]
/** Khoản thu nhập tay (ngoài phiếu học phí). */
export const INCOME_CATS = ["Học phí", "Bán nhạc cụ / sách", "Sự kiện / biểu diễn", "Khác"]
export const STUDENT_STATUS = { "": "Đang học", hold: "Bảo lưu", left: "Nghỉ học" } as const
export const EVENT_TYPES = ["Sự kiện / Open day", "Workshop / Lớp trải nghiệm", "Phát tờ rơi / Standee", "Hợp tác trường / đối tác", "Khuyến mãi / Quà tặng", "Biểu diễn / Tài trợ", "Khác"]
/** Mã ngân hàng hay dùng cho QR VietQR */
export const BANK_HINT = "MB, VCB, TCB, ACB, BIDV, ICB (VietinBank), VPB, TPB, STB (Sacombank)"
