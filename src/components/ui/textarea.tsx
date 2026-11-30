import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20 w-full min-w-0 rounded-xl border border-border-strong bg-surface px-3 py-2 text-sm text-foreground transition-colors outline-none placeholder:text-muted focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:bg-background disabled:opacity-60 aria-invalid:border-[var(--error)] aria-invalid:ring-2 aria-invalid:ring-[var(--error-ring)]",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
