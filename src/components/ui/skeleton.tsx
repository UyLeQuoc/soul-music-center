import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("skeleton-shimmer rounded-lg bg-secondary/80", className)}
      {...props}
    />
  )
}

export { Skeleton }
