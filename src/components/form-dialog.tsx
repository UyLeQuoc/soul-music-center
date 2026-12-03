/*
   Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
   Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
   are not permitted without written permission from the copyright holder.
*/
/* Form nhập liệu chung (thay cho hàm form() của app cũ): khai báo trường, nhận giá trị, gọi onSubmit.
   Ô nhập để trơn không icon trái. Trường bắt buộc có dấu * đỏ (khoá #15). */
import { useEffect, useState, type ReactNode } from "react"
import { Check, ChevronDown, ChevronsUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { DatePicker, TimeInput } from "@/components/common"
import { clean, num, searchKey } from "@/lib/format"
import { cn } from "@/lib/utils"

export interface Option {
  value: string
  label: string
  hint?: string
  /** Icon trước nhãn (logo nền tảng…) */
  icon?: ReactNode
}

export type Field = {
  key: string
  label: string
  type?: "text" | "tel" | "email" | "number" | "money" | "date" | "time" | "select" | "search" | "textarea" | "switch" | "password" | "multi"
  options?: Option[]
  required?: boolean
  hint?: ReactNode
  placeholder?: string
  /** Chiếm nửa hàng ở màn ≥ sm */
  half?: boolean
  /** Ẩn trường theo giá trị hiện tại của form */
  hidden?: (v: Values) => boolean
  /** Chọn "trống" được (select) */
  allowEmpty?: string
  /** Trường ít dùng: nằm trong khu "Thêm chi tiết" (đóng sẵn, tự mở khi có lỗi). */
  advanced?: boolean
  /** Ô tự vẽ (VD ô học viên kèm "Học bù 1 buổi"): đọc / ghi mọi giá trị của form. */
  render?: (x: { v: Values; set: (key: string, value: unknown) => void; id: string }) => ReactNode
}
export type Values = Record<string, unknown>

/** Ô chọn có tìm kiếm (danh sách dài: học viên, lớp). */
export function SearchSelect({ value, onChange, options, placeholder = "Chọn…", emptyLabel, id, className }: {
  value: string
  onChange: (v: string) => void
  options: Option[]
  placeholder?: string
  emptyLabel?: string
  id?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const cur = options.find((o) => o.value === value)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-strong bg-surface px-3 text-left text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus",
            !cur && "text-muted",
            className,
          )}
        >
          <span className="truncate">{cur ? cur.label : value ? value : placeholder}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
        <Command filter={(v, s) => (searchKey(v).includes(searchKey(s)) ? 1 : 0)}>
          <CommandInput placeholder="Gõ để tìm, không cần dấu…" />
          <CommandList className="max-h-72">
            <CommandEmpty>Không tìm thấy</CommandEmpty>
            {emptyLabel !== undefined ? (
              <CommandItem value={emptyLabel} onSelect={() => { onChange(""); setOpen(false) }}>
                <span className="text-muted">{emptyLabel}</span>
                {!value ? <Check className="ml-auto size-4" /> : null}
              </CommandItem>
            ) : null}
            {options.map((o) => (
              <CommandItem key={o.value} value={`${o.label} ${o.hint ?? ""} ${o.value}`} onSelect={() => { onChange(o.value); setOpen(false) }}>
                {o.icon}
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.hint ? <span className="shrink-0 text-xs text-muted">{o.hint}</span> : null}
                {o.value === value ? <Check className="size-4 shrink-0" /> : null}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

export function MoneyInput({ value, onChange, id }: { value: number; onChange: (v: number) => void; id?: string }) {
  return (
    <div className="relative">
      <Input
        id={id}
        inputMode="numeric"
        value={value ? num(value) : ""}
        placeholder="0"
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")) || 0)}
        className="pr-8 tabular-nums"
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">đ</span>
    </div>
  )
}

export function FieldControl({ f, value, set, id }: { f: Field; value: unknown; set: (v: unknown) => void; id: string }) {
  switch (f.type) {
    case "select":
      return (
        <Select value={String(value ?? "") || (f.allowEmpty !== undefined ? "__empty" : undefined)} onValueChange={(v) => set(v === "__empty" ? "" : v)}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder={f.placeholder ?? "Chọn…"} />
          </SelectTrigger>
          <SelectContent>
            {f.allowEmpty !== undefined ? <SelectItem value="__empty">{f.allowEmpty}</SelectItem> : null}
            {(f.options ?? []).map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.icon}
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
    case "search":
      return <SearchSelect id={id} value={String(value ?? "")} onChange={set} options={f.options ?? []} placeholder={f.placeholder} emptyLabel={f.allowEmpty} />
    case "date":
      return <DatePicker id={id} value={(value as string) || null} onChange={(v) => set(v ?? "")} allowClear={!f.required} />
    case "time":
      return <TimeInput id={id} value={String(value ?? "")} onChange={set} />
    case "money":
      return <MoneyInput id={id} value={Number(value) || 0} onChange={set} />
    case "number":
      return <Input id={id} type="number" inputMode="numeric" value={value === null || value === undefined ? "" : String(value)} onChange={(e) => set(e.target.value === "" ? "" : Number(e.target.value))} placeholder={f.placeholder} className="tabular-nums" />
    case "textarea":
      return <Textarea id={id} value={String(value ?? "")} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} />
    case "multi": {
      const cur = Array.isArray(value) ? (value as string[]) : []
      return (
        <div id={id} className="flex flex-wrap gap-2" role="group">
          {(f.options ?? []).map((o) => {
            const on = cur.includes(o.value)
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={on}
                onClick={() => set(on ? cur.filter((x) => x !== o.value) : [...cur, o.value])}
                className={cn(
                  "h-9 cursor-pointer rounded-lg border px-3 text-sm transition-colors",
                  on ? "border-primary/40 bg-primary-light font-medium text-primary" : "border-border-strong bg-surface text-foreground/80 hover:bg-button-hover",
                )}
              >
                {o.label}
              </button>
            )
          })}
        </div>
      )
    }
    case "switch":
      return (
        <div className="flex h-10 items-center">
          <Switch id={id} checked={!!value} onCheckedChange={set} />
        </div>
      )
    default:
      return (
        <Input
          id={id}
          type={f.type === "tel" ? "tel" : f.type === "email" ? "email" : f.type === "password" ? "password" : "text"}
          inputMode={f.type === "tel" ? "tel" : undefined}
          autoComplete={f.type === "password" ? "new-password" : "off"}
          value={String(value ?? "")}
          onChange={(e) => set(e.target.value)}
          placeholder={f.placeholder}
        />
      )
  }
}

export function FormDialog({ open, onOpenChange, title, description, fields, initial, onSubmit, submitLabel = "Lưu", wide }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  description?: string
  fields: Field[]
  initial: Values
  /** Trả về chuỗi lỗi để hiện trong form, hoặc void khi xong. */
  onSubmit: (v: Values) => Promise<string | void> | string | void
  submitLabel?: string
  wide?: boolean
}) {
  const [v, setV] = useState<Values>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")
  const [busy, setBusy] = useState(false)
  const [more, setMore] = useState(false)
  useEffect(() => {
    if (open) {
      setV(initial)
      setErrors({})
      setFormError("")
      setMore(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    for (const f of fields) {
      if (f.hidden?.(v)) continue
      const x = v[f.key]
      if (f.required && (x === "" || x === null || x === undefined || (Array.isArray(x) && !x.length))) errs[f.key] = `Chưa chọn ${f.label.toLowerCase()}`
    }
    setErrors(errs)
    if (Object.keys(errs).length) {
      if (fields.some((f) => f.advanced && errs[f.key])) setMore(true)
      return
    }
    const out: Values = { ...v }
    for (const f of fields) {
      if (["text", "tel", "email", "textarea", undefined].includes(f.type) && typeof out[f.key] === "string") out[f.key] = clean(out[f.key])
      if (f.type === "number" && out[f.key] === "") out[f.key] = 0
    }
    setBusy(true)
    try {
      const r = await onSubmit(out)
      if (typeof r === "string") setFormError(r)
      else onOpenChange(false)
    } catch {
      /* lỗi đã báo bằng toast */
    } finally {
      setBusy(false)
    }
  }

  const renderField = (f: Field) => {
              if (f.hidden?.(v)) return null
              const id = `f-${f.key}`
              return (
                <div key={f.key} className={cn("flex min-w-0 flex-col gap-1.5", !f.half && "sm:col-span-2")}>
                  <Label htmlFor={id} className="text-sm font-medium">
                    {f.label}
                    {f.required ? <span className="text-[var(--error-text)]"> *</span> : null}
                  </Label>
                  {f.render ? (
                    f.render({ v, id, set: (k, x) => setV((o) => ({ ...o, [k]: x })) })
                  ) : (
                    <FieldControl f={f} id={id} value={v[f.key]} set={(x) => setV((o) => ({ ...o, [f.key]: x }))} />
                  )}
                  {errors[f.key] ? (
                    <p className="text-xs text-[var(--error-text)]">{errors[f.key]}</p>
                  ) : f.hint ? (
                    <p className="text-xs text-pretty text-muted">{f.hint}</p>
                  ) : null}
                </div>
              )
              }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-lg", wide && "sm:max-w-2xl")}>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <DialogHeader className="border-b border-border px-5 pt-5 pb-4">
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <div className="grid min-h-0 grid-cols-1 gap-x-3 gap-y-4 overflow-y-auto px-5 py-4 sm:grid-cols-2">
            {fields.filter((f) => !f.advanced).map((f) => renderField(f))}
            {fields.some((f) => f.advanced && !f.hidden?.(v)) ? (
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setMore(!more)}
                  aria-expanded={more}
                  className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-primary hover:underline"
                >
                  <ChevronDown className={cn("size-4 transition-transform duration-200", !more && "-rotate-90")} aria-hidden />
                  {more ? "Ẩn chi tiết" : `Thêm chi tiết (${fields.filter((f) => f.advanced && !f.hidden?.(v)).length})`}
                </button>
              </div>
            ) : null}
            {more ? fields.filter((f) => f.advanced).map((f) => renderField(f)) : null}
            {formError ? <p className="rounded-lg border border-[var(--error-border)] bg-[var(--error-bg)] px-3 py-2 text-sm text-[var(--error-strong)] sm:col-span-2">{formError}</p> : null}
          </div>
          <DialogFooter className="m-0 border-t border-border px-5 py-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" variant="default" isLoading={busy}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Hộp xác nhận. danger = việc mất dữ liệu (đỏ, khoá #1–3). */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm, danger }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  description?: ReactNode
  confirmLabel: string
  onConfirm: () => Promise<void> | void
  danger?: boolean
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
          {description ? <DialogDescription className="text-pretty">{description}</DialogDescription> : null}
        </DialogHeader>
        <DialogFooter className="m-0 border-0 p-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            variant={danger ? "destructive" : "default"}
            isLoading={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
                onOpenChange(false)
              } finally {
                setBusy(false)
              }
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
