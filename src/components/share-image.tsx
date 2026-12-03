/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Nút gửi phiếu dạng ảnh: điện thoại "Gửi ảnh" (bảng chia sẻ → Zalo) + "Lưu ảnh";
   máy tính "Chép ảnh" (dán vào Zalo PC bằng Ctrl+V) + "Tải ảnh PNG". */
import { useState, type RefObject } from "react"
import { Copy, ImageDown, Share2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { canCopyImage, canShareFiles, copyPng, downloadBlob, elementToPng, sharePng } from "@/lib/doc-image"

export function ShareImageButtons({ target, fileName, title, primary = true }: { target: RefObject<HTMLElement | null>; fileName: string; title: string; primary?: boolean }) {
  const [busy, setBusy] = useState<"share" | "copy" | "save" | null>(null)
  const share = canShareFiles()
  const copy = !share && canCopyImage()
  const make = () => {
    if (!target.current) return Promise.reject(new Error("Chưa có phiếu"))
    return elementToPng(target.current)
  }
  const run = async (kind: "share" | "copy" | "save") => {
    setBusy(kind)
    try {
      if (kind === "copy") {
        await copyPng(make())
        toast.success("Đã chép ảnh phiếu", { description: "Mở Zalo, chọn người nhận rồi dán (Ctrl+V)." })
      } else {
        const blob = await make()
        if (kind === "share") await sharePng(blob, fileName, title)
        else {
          downloadBlob(blob, fileName)
          toast.success("Đã lưu ảnh phiếu", { description: fileName })
        }
      }
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return
      if (kind === "copy") {
        // Trình duyệt không cho chép ảnh: tải về thay thế
        try {
          downloadBlob(await make(), fileName)
          toast.info("Trình duyệt không cho chép ảnh, đã tải ảnh về để gửi.")
          return
        } catch {
          /* rơi xuống báo lỗi */
        }
      }
      toast.error("Không tạo được ảnh phiếu", { description: "Thử lại, hoặc dùng In phiếu → Lưu thành PDF." })
    } finally {
      setBusy(null)
    }
  }
  return (
    <>
      {share ? (
        <Button variant={primary ? "default" : "outline"} onClick={() => void run("share")} isLoading={busy === "share"}>
          <Share2 /> Gửi ảnh
        </Button>
      ) : null}
      {copy ? (
        <Button variant={primary ? "default" : "outline"} onClick={() => void run("copy")} isLoading={busy === "copy"}>
          <Copy /> Chép ảnh
        </Button>
      ) : null}
      <Button variant="outline" onClick={() => void run("save")} isLoading={busy === "save"}>
        <ImageDown /> {share ? "Lưu ảnh" : "Tải ảnh PNG"}
      </Button>
    </>
  )
}
