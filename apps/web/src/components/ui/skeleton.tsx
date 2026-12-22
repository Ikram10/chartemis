import { cn } from "cn"

/** `outline` stands in for a control or a large area, so a loading page stays quiet; the default is a line of text. */
function Skeleton({ className, variant = "fill", ...props }: React.ComponentProps<"div"> & { variant?: "fill" | "outline" }) {
  return (
    <div
      data-slot="skeleton"
      // D10: a fill you can see (3:1 on a card in both themes), still under reduced motion.
      className={cn("animate-pulse rounded-md motion-reduce:animate-none", variant === "outline" ? "border border-(--ct-skeleton)" : "bg-(--ct-skeleton)", className)}
      {...props}
    />
  )
}

export { Skeleton }
