/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Chụp phiếu báo / biên lai thành ảnh PNG để gửi qua Zalo (chép dán, tải về, hoặc chia sẻ trên điện thoại).
   Ảnh ngoài trang (QR VietQR) được tải trước thành data URL: link .png của VietQR chuyển hướng sang .svg mà
   bước chuyển hướng không có CORS, nên lấy thẳng bản .svg (có CORS) rồi mới chụp. */
import { toBlob } from "html-to-image"

const fetchable = (src: string) => src.replace(/^(https:\/\/img\.vietqr\.io\/image\/[^?]+)\.png(\?|$)/, "$1.svg$2")

function blobToDataUrl(b: Blob) {
  return new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })
}

/** Đổi tạm ảnh khác nguồn trong `el` thành data URL; trả về hàm trả lại như cũ. */
async function inlineImages(el: HTMLElement) {
  const back: [HTMLImageElement, string][] = []
  for (const img of Array.from(el.querySelectorAll("img"))) {
    const src = img.currentSrc || img.src
    if (!src || src.startsWith("data:") || src.startsWith(window.location.origin)) continue
    try {
      const r = await fetch(fetchable(src), { mode: "cors" })
      if (!r.ok) continue
      const data = await blobToDataUrl(await r.blob())
      back.push([img, img.src])
      img.src = data
      await img.decode().catch(() => undefined)
    } catch {
      /* để nguyên; ảnh đó có thể thiếu trong bản chụp */
    }
  }
  return () => back.forEach(([img, src]) => (img.src = src))
}

/** Chụp một phần tử thành PNG (nét gấp đôi, nền trắng). */
export async function elementToPng(el: HTMLElement): Promise<Blob> {
  const restore = await inlineImages(el)
  try {
    const blob = await toBlob(el, { pixelRatio: 2, backgroundColor: "#ffffff", skipFonts: true, width: el.scrollWidth, height: el.scrollHeight })
    if (!blob) throw new Error("Không tạo được ảnh")
    return blob
  } finally {
    restore()
  }
}

/** Chép ảnh vào bộ nhớ tạm (dán thẳng vào Zalo PC bằng Ctrl+V). Truyền Promise để Safari giữ được thao tác bấm. */
export async function copyPng(blob: Promise<Blob>) {
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
}

export function canCopyImage() {
  return typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write
}

/** Điện thoại có bảng chia sẻ nhận file (chọn Zalo trong đó). */
export function canShareFiles() {
  if (!navigator.canShare) return false
  try {
    return navigator.canShare({ files: [new File([new Blob()], "x.png", { type: "image/png" })] })
  } catch {
    return false
  }
}

export async function sharePng(blob: Blob, fileName: string, title: string) {
  await navigator.share({ files: [new File([blob], fileName, { type: "image/png" })], title })
}

export function downloadBlob(blob: Blob, fileName: string) {
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/** Tên file an toàn, không dấu: "Phieu-bao-Nguyen-Van-A-2026-11-30.png" */
export function pngName(...parts: (string | number | null | undefined)[]) {
  const s = parts
    .filter((x) => x !== null && x !== undefined && x !== "")
    .join("-")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `${s || "phieu"}.png`
}

/** Ảnh QR VietQR thành PNG thật (link .png của VietQR thực ra trả SVG qua chuyển hướng không CORS). */
export async function qrPng(url: string, size = 600): Promise<Blob> {
  const r = await fetch(fetchable(url), { mode: "cors" })
  if (!r.ok) throw new Error(String(r.status))
  const data = await blobToDataUrl(await r.blob())
  const img = new Image()
  img.src = data
  await img.decode()
  const ratio = img.naturalHeight && img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1
  const c = document.createElement("canvas")
  c.width = size
  c.height = Math.round(size * ratio)
  const g = c.getContext("2d")!
  g.fillStyle = "#fff"
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/png"))
}
