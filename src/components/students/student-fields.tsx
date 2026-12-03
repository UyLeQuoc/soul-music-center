/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Ô hồ sơ học viên dùng chung cho Đăng ký học viên (bước 1) và Sửa học viên: cùng thứ tự, cùng chữ, cùng gợi ý. */
import type { Field } from "@/components/form-dialog"
import { PlatformIcon } from "@/components/platform-icon"
import { LEVELS, SOURCES, SUBJECTS } from "@/lib/constants"

export function studentInfoFields({ source, subjectHint, requirePackage }: {
  /** Nguồn đang chọn (giữ được nguồn cũ không còn trong danh sách) */
  source?: string
  subjectHint?: string
  /** Đăng ký mới bắt buộc có gói; sửa hồ sơ cũ thì không */
  requirePackage?: boolean
}): Field[] {
  const sources = source && !SOURCES.includes(source) ? [...SOURCES, source] : SOURCES
  return [
    { key: "name", label: "Họ tên học viên", required: true },
    { key: "phone", label: "Số điện thoại", type: "tel", half: true },
    { key: "parent", label: "Phụ huynh", half: true, placeholder: "Nếu có", hint: "Anh chị em cùng phụ huynh thì ghi giống nhau để gộp phiếu" },
    { key: "source", label: "Nguồn", type: "select", half: true, allowEmpty: "Chưa rõ", options: sources.map((x) => ({ value: x, label: x, icon: <PlatformIcon name={x} /> })) },
    { key: "referrer", label: "Người giới thiệu", half: true, placeholder: "Nếu có: tên HV, phụ huynh…" },
    { key: "subject", label: "Môn học", type: "select", required: true, half: true, options: SUBJECTS.map((x) => ({ value: x, label: x })), hint: subjectHint },
    { key: "level", label: "Trình độ", type: "select", half: true, options: LEVELS.map((x) => ({ value: x, label: x })) },
    { key: "package_sessions", label: "Gói: số buổi", type: "number", required: requirePackage, half: true },
    { key: "package_fee", label: "Học phí gói", type: "money", required: requirePackage, half: true },
  ]
}

/** Ô ít dùng (ẩn sau "Thêm chi tiết") */
export const studentMoreFields = (opts?: { newStudent?: boolean }): Field[] => [
  { key: "reg_year", label: "Năm đăng ký", type: "number", half: true },
  { key: "code", label: "Mã học viên", half: true, placeholder: "Tự tạo", hint: "Để trống thì tự tạo: chữ cái đầu tên - môn - năm" },
  {
    key: "opening_balance",
    label: "Số buổi tồn từ sổ cũ",
    type: "number",
    half: true,
    hint: opts?.newStudent ? "Thường để 0 với học viên mới" : "App tự trừ theo điểm danh và cộng khi thu học phí",
  },
]
