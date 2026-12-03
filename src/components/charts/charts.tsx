/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Biểu đồ SVG nhẹ cho Báo cáo tài chính (ui-ux charts.md): một màu --chart-fill, nhiều chuỗi thì đậm nhạt,
   không hiệu ứng vào trang, số đi kèm mọi phần. Rê chuột / phím mũi tên đổi mốc đang đọc, không tooltip nổi. */
import { type ReactNode, useEffect, useRef, useState, type KeyboardEvent } from "react"
import { money } from "@/lib/format"
import { cn } from "@/lib/utils"

/** 12,4 tr · 1,2 tỷ · 350k · -2,5 tr */
export function moneyShort(n: number) {
  const v = Math.round(Number(n) || 0)
  const a = Math.abs(v)
  const s = v < 0 ? "-" : ""
  const f = (x: number) => x.toFixed(1).replace(".0", "").replace(".", ",")
  if (a >= 1e9) return `${s}${f(a / 1e9)} tỷ`
  if (a >= 1e6) return `${s}${f(a / 1e6)} tr`
  if (a >= 1e3) return `${s}${Math.round(a / 1e3)}k`
  return `${s}${a}`
}

function niceStep(range: number) {
  const r = range || 1
  const p = Math.pow(10, Math.floor(Math.log10(r)))
  const f = r / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p
}
function scale(values: number[], ticks = 4) {
  let max = Math.max(0, ...values)
  let min = Math.min(0, ...values)
  if (max === min) max = min + 1
  const step = niceStep((max - min) / ticks)
  max = Math.ceil(max / step - 1e-9) * step
  min = Math.floor(min / step + 1e-9) * step
  const lines: number[] = []
  for (let v = min; v <= max + step / 2; v += step) lines.push(Math.abs(v) < step / 1e3 ? 0 : v)
  return { min, max, lines }
}
/** Khung cuộn ngang mở sẵn ở mép phải: mốc mới nhất luôn thấy khi biểu đồ rộng hơn khung. */
function useScrollToEnd(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [dep])
  return ref
}

const onArrows = (e: KeyboardEvent, n: number, sel: number, set: (i: number) => void) => {
  if (e.key === "ArrowRight") set(Math.min(n - 1, sel + 1))
  else if (e.key === "ArrowLeft") set(Math.max(0, sel - 1))
  else return
  e.preventDefault()
}

/* Bậc đậm nhạt của --chart-fill theo số chuỗi / phần (charts.md, mục Màu). */
const SHADES: Record<number, number[]> = { 1: [1], 2: [1, 0.45], 3: [1, 0.45, 0.15], 4: [1, 0.65, 0.35, 0.15] }

export interface BarSeries {
  name: string
  values: number[]
}

/** Cột nhóm (tối đa 2 chuỗi) + một đường. Mốc `running` là kỳ chưa hết: vẽ nhạt, nhãn "đang chạy". */
export function GroupedBarsLine({ labels, bars, line, running, ariaLabel }: { labels: string[]; bars: BarSeries[]; line?: BarSeries; running?: number; ariaLabel: string }) {
  const n = labels.length
  const last = n - 1
  const [sel, setSel] = useState(last)
  const cur = Math.min(sel, last)
  const all = [...bars.flatMap((b) => b.values), ...(line?.values ?? [])]
  const { min, max, lines } = scale(all)
  const L = 52
  const R = 8
  const T = 12
  const B = 26
  const H = 200
  const gw = 48
  const W = L + R + gw * Math.max(n, 1)
  const y = (v: number) => T + (H - T - B) * (1 - (v - min) / (max - min))
  const bw = Math.min(16, (gw * 0.6) / Math.max(bars.length, 1))
  const shades = SHADES[bars.length] ?? SHADES[2]
  const cx = (i: number) => L + gw * i + gw / 2
  const scrollRef = useScrollToEnd(n)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-live="polite">
        <span className="font-medium text-foreground">
          {labels[cur]}
          {running === cur ? " · đang chạy" : ""}
        </span>
        {bars.map((b, j) => (
          <span key={b.name} className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-chart-fill" style={{ opacity: shades[j] }} aria-hidden />
            {b.name} <span className="font-semibold text-foreground tabular-nums">{moneyShort(b.values[cur] ?? 0)}</span>
          </span>
        ))}
        {line ? (
          <span className="inline-flex items-center gap-1.5">
            <i className="h-0.5 w-3 rounded-full bg-foreground" aria-hidden />
            {line.name} <span className={cn("font-semibold tabular-nums", (line.values[cur] ?? 0) < 0 ? "text-[var(--error-strong)]" : "text-foreground")}>{moneyShort(line.values[cur] ?? 0)}</span>
          </span>
        ) : null}
      </div>
      <div ref={scrollRef} className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          style={{ minWidth: W }}
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={(e) => onArrows(e, n, cur, setSel)}
          className="block outline-hidden"
          fontSize={11}
        >
          {lines.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? "var(--border-strong)" : "var(--border)"} />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fill="var(--muted)" className="tabular-nums">
                {moneyShort(v)}
              </text>
            </g>
          ))}
          {labels.map((t, i) => (
            <g key={t}>
              {i === cur ? <rect x={L + gw * i + 2} y={T} width={gw - 4} height={H - T - B} rx={6} fill="var(--foreground)" opacity={0.04} /> : null}
              <g opacity={running === i ? 0.55 : 1}>
                {bars.map((b, j) => {
                  const v = b.values[i] ?? 0
                  const x = cx(i) - (bw * bars.length + 3 * (bars.length - 1)) / 2 + j * (bw + 3)
                  const y0 = y(0)
                  const y1 = y(v)
                  return <rect key={b.name} x={x} y={Math.min(y0, y1)} width={bw} height={Math.max(Math.abs(y0 - y1), v ? 1 : 0)} rx={2} fill="var(--chart-fill)" fillOpacity={shades[j]} />
                })}
              </g>
              <text x={cx(i)} y={H - 8} textAnchor="middle" fill={i === cur ? "var(--foreground)" : "var(--muted)"} fontWeight={i === cur ? 600 : 400}>
                {t}
              </text>
            </g>
          ))}
          {line ? (
            <>
              <polyline fill="none" stroke="var(--foreground)" strokeWidth={2} strokeLinejoin="round" points={line.values.map((v, i) => `${cx(i)},${y(v)}`).join(" ")} />
              <circle cx={cx(cur)} cy={y(line.values[cur] ?? 0)} r={4} fill="var(--surface)" stroke="var(--foreground)" strokeWidth={2} />
            </>
          ) : null}
          {labels.map((t, i) => (
            <rect key={`hit-${t}`} x={L + gw * i} y={0} width={gw} height={H} fill="transparent" onMouseEnter={() => setSel(i)} onClick={() => setSel(i)}>
              <title>{t}</title>
            </rect>
          ))}
        </svg>
      </div>
    </div>
  )
}

/** Một đường (luỹ kế): đường 0 mảnh, chấm + số ở mốc đang đọc (mặc định mốc cuối). */
export function LineChart({ labels, values, ariaLabel, name }: { labels: string[]; values: number[]; ariaLabel: string; name: string }) {
  const n = labels.length
  const [sel, setSel] = useState(n - 1)
  const cur = Math.min(sel, n - 1)
  const { min, max } = scale(values)
  const L = 8
  const R = 8
  const T = 22
  const B = 24
  const H = 180
  const gw = 36
  const W = L + R + gw * Math.max(n, 1)
  const y = (v: number) => T + (H - T - B) * (1 - (v - min) / (max - min))
  const cx = (i: number) => L + gw * i + gw / 2
  const v = values[cur] ?? 0
  const scrollRef = useScrollToEnd(n)
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted" aria-live="polite">
        {labels[cur]} · {name} <span className={cn("font-semibold tabular-nums", v < 0 ? "text-[var(--error-strong)]" : "text-foreground")}>{money(v)}</span>
      </p>
      <div ref={scrollRef} className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          style={{ minWidth: Math.min(W, 340) }}
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={(e) => onArrows(e, n, cur, setSel)}
          className="block outline-hidden"
          fontSize={11}
        >
          <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--border-strong)" />
          <polyline fill="none" stroke="var(--chart-fill)" strokeWidth={2} strokeLinejoin="round" points={values.map((x, i) => `${cx(i)},${y(x)}`).join(" ")} />
          <circle cx={cx(cur)} cy={y(v)} r={4.5} fill="var(--chart-fill)" />
          <text x={cx(cur)} y={y(v) - 10} textAnchor={cur === 0 ? "start" : cur === n - 1 ? "end" : "middle"} fontWeight={600} fill="var(--foreground)" className="tabular-nums">
            {moneyShort(v)}
          </text>
          {labels.map((t, i) => (
            <g key={t}>
              <text x={cx(i)} y={H - 6} textAnchor="middle" fill={i === cur ? "var(--foreground)" : "var(--muted)"} fontWeight={i === cur ? 600 : 400}>
                {t}
              </text>
              <rect x={L + gw * i} y={0} width={gw} height={H} fill="transparent" onMouseEnter={() => setSel(i)} onClick={() => setSel(i)}>
                <title>{t}</title>
              </rect>
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}

export interface Part {
  label: string
  value: number
  /** Màu riêng của phần (bảng SERIES). Bỏ trống = đậm nhạt của --chart-fill. */
  color?: string
}

/* Bảng màu phân loại (dataviz, đã chạy validate_palette: lệch màu người mù màu ≥ 11,8 giữa hai ô kề nhau theo đúng thứ tự này).
   Gán cố định theo thực thể (môn, loại chi phí), không theo thứ hạng; phần thứ 8 trở đi gộp vào "Khác" màu xám. */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"] as const
export const SERIES_OTHER = "#a8a29e"

/** Chữ trên lát: đen hay trắng, bên nào tương phản hơn với màu nền. */
function inkOn(hex: string) {
  const ch = hex.match(/\w\w/g)?.map((x) => {
    const c = parseInt(x, 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  if (!ch || ch.length < 3) return "#1c1917"
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
  return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? "#1c1917" : "#ffffff"
}

/** Lát vành khuyên từ góc a0 tới a1 (radian, 0 = 12 giờ, theo chiều kim đồng hồ). */
function ring(a0: number, a1: number, R: number, r: number) {
  const end = Math.min(a1, a0 + Math.PI * 2 - 1e-4)
  const pt = (ang: number, rad: number) => `${(50 + rad * Math.sin(ang)).toFixed(3)} ${(50 - rad * Math.cos(ang)).toFixed(3)}`
  const large = end - a0 > Math.PI ? 1 : 0
  return `M${pt(a0, R)} A${R} ${R} 0 ${large} 1 ${pt(end, R)} L${pt(end, r)} A${r} ${r} 0 ${large} 0 ${pt(a0, r)}Z`
}

/**
 * Biểu đồ tròn (vành khuyên): tổng ở giữa, % in trên lát đủ lớn, bảng số bên cạnh.
 * Rê chuột / chạm vào lát hoặc dòng bảng: lát đó nổi lên, giữa vòng hiện tên, số tiền, %.
 * keepOrder: giữ đúng thứ tự truyền vào (khi đã gán màu theo thực thể) thay vì xếp lớn xuống nhỏ.
 */
export function Donut({ items, totalLabel = "Tổng", keepOrder }: { items: Part[]; totalLabel?: string; keepOrder?: boolean }) {
  const [hover, setHover] = useState<number | null>(null)
  const parts = items.filter((x) => x.value > 0)
  if (!keepOrder) parts.sort((a, b) => b.value - a.value)
  const total = parts.reduce((a, x) => a + x.value, 0)
  const shades = SHADES[Math.min(Math.max(parts.length, 1), 4)]
  const fillOf = (p: Part) => p.color ?? "var(--chart-fill)"
  const opacityOf = (p: Part, i: number) => (p.color ? 1 : shades[i])
  const pct = (v: number) => (total ? (v * 100) / total : 0)
  const pctText = (v: number) => {
    const x = pct(v)
    return x > 0 && x < 1 ? "<1%" : `${Math.round(x)}%`
  }
  const R = 48
  const r = 29
  const angle = (v: number) => (v / (total || 1)) * Math.PI * 2
  const slices = parts.map((p, i) => {
    const before = parts.slice(0, i).reduce((a, x) => a + x.value, 0)
    return { p, i, a0: angle(before), a1: angle(before + p.value) }
  })
  const cur = hover != null ? parts[hover] : undefined
  return (
    <div className="@container">
      <div className="flex flex-col items-center gap-4 @md:flex-row @md:gap-5">
        <div className="relative size-40 shrink-0">
          <svg
            viewBox="0 0 100 100"
            className="size-full overflow-visible"
            role="img"
            aria-label={`${totalLabel} ${money(total)}: ${parts.map((p) => `${p.label} ${money(p.value)} (${pctText(p.value)})`).join(", ")}`}
          >
            {parts.length ? null : <circle cx={50} cy={50} r={(R + r) / 2} fill="none" stroke="var(--foreground)" strokeOpacity={0.06} strokeWidth={R - r} />}
            {slices.map(({ p, i, a0, a1 }) => (
              <path
                key={p.label}
                d={ring(a0, a1, hover === i ? R + 1.5 : R, r)}
                fill={fillOf(p)}
                fillOpacity={opacityOf(p, i)}
                stroke="var(--surface)"
                strokeWidth={parts.length > 1 ? 1.2 : 0}
                strokeLinejoin="round"
                opacity={hover == null || hover === i ? 1 : 0.35}
                className="cursor-pointer transition-opacity duration-150"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(hover === i ? null : i)}
              >
                <title>{`${p.label}: ${money(p.value)} (${pctText(p.value)})`}</title>
              </path>
            ))}
            {slices.map(({ p, i, a0, a1 }) => {
              if (!p.color || pct(p.value) < 8 || parts.length < 2) return null
              const mid = (a0 + a1) / 2
              const rad = (R + r) / 2
              return (
                <text
                  key={`t-${p.label}`}
                  x={50 + rad * Math.sin(mid)}
                  y={50 - rad * Math.cos(mid)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={7}
                  fontWeight={600}
                  fill={inkOn(p.color)}
                  opacity={hover == null || hover === i ? 1 : 0.35}
                  className="pointer-events-none tabular-nums"
                >
                  {pctText(p.value)}
                </text>
              )
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-9 text-center" aria-live="polite">
            {cur ? (
              <>
                <span className="line-clamp-2 text-[11px] leading-tight text-muted">{cur.label}</span>
                <span className="text-sm font-semibold tabular-nums">{moneyShort(cur.value)}</span>
                <span className="text-xs font-medium text-muted tabular-nums">{pctText(cur.value)}</span>
              </>
            ) : (
              <>
                <span className="text-base font-semibold tabular-nums">{moneyShort(total)}</span>
                <span className="text-xs text-muted">{totalLabel}</span>
              </>
            )}
          </div>
        </div>
        {parts.length ? (
          <ul className="w-full min-w-0 flex-1 divide-y divide-border text-sm" onMouseLeave={() => setHover(null)}>
            {parts.map((p, i) => (
              <li
                key={p.label}
                tabIndex={0}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className={cn("flex items-center gap-2 rounded-md py-1.5 outline-hidden transition-opacity focus-visible:bg-item-hover", hover != null && hover !== i && "opacity-55")}
              >
                <i className="size-3 shrink-0 rounded-[3px]" style={{ background: fillOf(p), opacity: opacityOf(p, i) }} aria-hidden />
                <span className="min-w-0 flex-1 leading-snug text-pretty">{p.label}</span>
                <span className="shrink-0 font-medium tabular-nums">{money(p.value)}</span>
                <span className="w-10 shrink-0 text-right font-medium text-muted tabular-nums">{pctText(p.value)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Chưa có dữ liệu trong kỳ này.</p>
        )}
      </div>
    </div>
  )
}

/** Danh sách thanh ngang xếp lớn dần (thay donut khi quá 4 phần). */
export function BarList({ items, dot, icon, empty = "Chưa có dữ liệu trong kỳ này." }: { items: Part[]; dot?: (label: string) => string; icon?: (label: string) => ReactNode; empty?: string }) {
  const parts = items.filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
  const total = parts.reduce((a, x) => a + x.value, 0)
  const top = parts[0]?.value ?? 1
  if (!parts.length) return <p className="py-2 text-sm text-muted">{empty}</p>
  return (
    <ul className="flex flex-col">
      {parts.map((p) => (
        <li key={p.label} className="py-2 first:pt-0">
          <div className="flex items-baseline gap-3 text-sm">
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              {dot ? <i className={cn("size-2 shrink-0 rounded-full", dot(p.label))} aria-hidden /> : null}
              {icon ? icon(p.label) : null}
              <span className="truncate" title={p.label}>
                {p.label}
              </span>
            </span>
            <span className="shrink-0 font-medium tabular-nums">{money(p.value)}</span>
            <span className="w-10 shrink-0 text-right text-xs text-muted tabular-nums">{Math.round((p.value * 100) / total)}%</span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-foreground/5">
            <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(2, (p.value * 100) / top)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
