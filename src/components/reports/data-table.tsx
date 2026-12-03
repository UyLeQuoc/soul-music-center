/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Bảng dùng ở Tổng quan, Báo cáo, Tiềm năng: màn ≥ sm là bảng, dưới sm thành danh sách dòng (ui-ux, Bảng dữ liệu). */
import { Fragment, useState, type ReactNode } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Table, Td, Th } from "@/components/common"
import { cn } from "@/lib/utils"

export interface Col<T> {
  key: string
  head: ReactNode
  cell: (r: T, i: number) => ReactNode
  align?: "right" | "center"
  className?: string
}

export function DataTable<T>({ rows, cols, rowKey, mobile, empty, foot, className, detail, detailLabel = "Xem chi tiết" }: {
  rows: T[]
  cols: Col<T>[]
  rowKey: (r: T, i: number) => string
  /** Nội dung một dòng ở màn hẹp */
  mobile: (r: T, i: number) => ReactNode
  empty?: ReactNode
  /** Dòng tổng ở cuối bảng (chỉ màn ≥ sm); màn hẹp truyền vào mobileFoot qua `empty` */
  foot?: ReactNode
  className?: string
  /** Bấm một dòng để mở khung thả xuống bên dưới (VD các buổi đã dạy của GV). */
  detail?: (r: T) => ReactNode
  detailLabel?: string
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const toggle = (k: string) =>
    setOpen((o) => {
      const n = new Set(o)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })
  if (!rows.length) return <div className="px-4 py-6 text-sm text-muted sm:px-5">{empty ?? "Chưa có dữ liệu"}</div>
  return (
    <div className={className}>
      <Table className="hidden sm:block">
        <thead>
          <tr>
            {detail ? (
              <Th className="w-8">
                <span className="sr-only">{detailLabel}</span>
              </Th>
            ) : null}
            {cols.map((c) => (
              <Th key={c.key} align={c.align} className={c.className}>
                {c.head}
              </Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const k = rowKey(r, i)
            const isOpen = open.has(k)
            return (
              <Fragment key={k}>
                <tr
                  className={cn("[&:last-child>td]:border-b-0", detail && "cursor-pointer hover:bg-item-hover", isOpen && "bg-surface-hover")}
                  onClick={detail ? () => toggle(k) : undefined}
                  aria-expanded={detail ? isOpen : undefined}
                >
                  {detail ? (
                    <Td className="w-8 pr-0">
                      <button type="button" aria-label={detailLabel} aria-expanded={isOpen} className="flex size-6 cursor-pointer items-center justify-center rounded-md text-muted" onClick={(e) => (e.stopPropagation(), toggle(k))}>
                        <ChevronRight className={cn("size-4 transition-transform duration-200", isOpen && "rotate-90")} aria-hidden />
                      </button>
                    </Td>
                  ) : null}
                  {cols.map((c) => (
                    <Td key={c.key} align={c.align} className={c.className}>
                      {c.cell(r, i)}
                    </Td>
                  ))}
                </tr>
                {detail && isOpen ? (
                  <tr>
                    <td colSpan={cols.length + 1} className="border-b border-border bg-surface-hover px-4 pt-1 pb-4 sm:px-5">
                      {detail(r)}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            )
          })}
        </tbody>
        {foot ? <tfoot>{foot}</tfoot> : null}
      </Table>
      <ul className="divide-y divide-border sm:hidden">
        {rows.map((r, i) => {
          const k = rowKey(r, i)
          const isOpen = open.has(k)
          return (
            <li key={k} className="px-4 py-3">
              {detail ? (
                <button type="button" className="flex w-full cursor-pointer items-start gap-2 text-left" aria-expanded={isOpen} onClick={() => toggle(k)}>
                  <span className="min-w-0 flex-1">{mobile(r, i)}</span>
                  <ChevronRight className={cn("mt-1 size-4 shrink-0 text-muted transition-transform duration-200", isOpen && "rotate-90")} aria-hidden />
                </button>
              ) : (
                mobile(r, i)
              )}
              {detail && isOpen ? <div className="mt-3">{detail(r)}</div> : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Phân trang: "1 tới 25 trong 180 …" + ‹ 1 2 3 … › (ui-ux, small-controls). Một trang thì ẩn nút. */
export function Pagination({ page, pageSize, total, onPage, unit }: { page: number; pageSize: number; total: number; onPage: (p: number) => void; unit: string }) {
  if (!total) return null
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const nums: (number | "…")[] = []
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - page) <= 1) nums.push(p)
    else if (nums[nums.length - 1] !== "…") nums.push("…")
  }
  return (
    <div className="flex flex-col gap-2 border-t border-border-strong px-4 py-3 sm:flex-row sm:items-center sm:px-5">
      <p className="text-sm text-muted tabular-nums">
        {from} tới {to} trong {total} {unit}
      </p>
      {pages > 1 ? (
        <nav className="flex items-center gap-1 sm:ml-auto" aria-label="Phân trang">
          <Button variant="ghost" size="icon-sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước">
            <ChevronLeft />
          </Button>
          {nums.map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="w-8 text-center text-sm text-muted">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                aria-current={n === page ? "page" : undefined}
                onClick={() => onPage(n)}
                className={cn(
                  "h-8 min-w-8 cursor-pointer rounded-lg px-2 text-sm tabular-nums transition-colors",
                  n === page ? "bg-secondary font-medium text-foreground" : "text-muted hover:bg-item-hover hover:text-foreground",
                )}
              >
                {n}
              </button>
            ),
          )}
          <Button variant="ghost" size="icon-sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Trang sau">
            <ChevronRight />
          </Button>
        </nav>
      ) : null}
    </div>
  )
}
