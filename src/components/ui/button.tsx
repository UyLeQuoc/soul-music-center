import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle } from "lucide-react"
import { Slot } from "radix-ui"
import { cn } from "@/lib/utils"

/* Bốn dạng của skill (I1): outline là MẶC ĐỊNH, primary cho hành động chính duy nhất của một khu,
   secondary, ghost. destructive = nút nguy hiểm nền mờ rose (khoá #2). */
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 text-sm font-medium whitespace-nowrap transition-[background-color,color,translate] duration-150 ease-out outline-hidden select-none hover:-translate-y-px active:translate-y-px motion-reduce:transform-none aria-busy:translate-y-0 disabled:cursor-not-allowed disabled:not-aria-busy:opacity-50 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        outline: "border border-border-strong bg-surface text-foreground hover:bg-button-hover",
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        secondary: "bg-secondary text-foreground hover:bg-secondary-hover",
        ghost: "bg-transparent text-muted hover:bg-foreground/5 hover:text-foreground",
        destructive: "bg-[var(--danger-bg)] text-[var(--danger)] hover:bg-[var(--danger-bg-hover)]",
        link: "text-primary underline-offset-4 hover:translate-y-0 hover:underline",
      },
      size: {
        default: "min-h-10 rounded-xl px-4 py-2",
        sm: "h-8 rounded-lg px-3 text-[13px]",
        lg: "min-h-11 rounded-xl px-5 py-2",
        icon: "size-10 rounded-xl",
        "icon-sm": "size-8 rounded-lg",
        "icon-xs": "size-7 rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: { variant: "outline", size: "default" },
  }
)

function Button({
  className,
  variant = "outline",
  size = "default",
  asChild = false,
  isLoading = false,
  onClick,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; isLoading?: boolean }) {
  const Comp = asChild ? Slot.Root : "button"
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-busy={isLoading || undefined}
      aria-disabled={isLoading || undefined}
      onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
        if (isLoading) { e.preventDefault(); return }
        onClick?.(e)
      }}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {asChild ? children : (
        <>
          {isLoading ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : null}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
