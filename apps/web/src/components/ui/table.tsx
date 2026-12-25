"use client"

import * as React from "react"
import { cn } from "cn"

/** Which edges hide more of the table: they fade, so it is clear that it scrolls sideways. */
function useMoreAt(ref: React.RefObject<HTMLDivElement | null>) {
  const [more, setMore] = React.useState<"left" | "right" | "both" | undefined>(undefined)
  React.useEffect(() => {
    const box = ref.current
    if (!box) return
    const read = () => {
      const left = box.scrollLeft > 1
      const right = box.scrollWidth - box.clientWidth - box.scrollLeft > 1
      setMore(left && right ? "both" : left ? "left" : right ? "right" : undefined)
    }
    read()
    // The box and its table each change size on their own (a rotated phone, a filter, a longer row).
    const sizes = new ResizeObserver(read)
    sizes.observe(box)
    if (box.firstElementChild) sizes.observe(box.firstElementChild)
    box.addEventListener("scroll", read, { passive: true })
    return () => {
      sizes.disconnect()
      box.removeEventListener("scroll", read)
    }
  }, [ref])
  return more
}

function Table({ className, scrollLabel, ...props }: React.ComponentProps<"table"> & {
  /** Names the scroll container and makes it keyboard reachable, for a table that can scroll sideways. */
  scrollLabel?: string
}) {
  const box = React.useRef<HTMLDivElement>(null)
  const more = useMoreAt(box)
  return (
    <div
      ref={box}
      data-slot="table-container"
      data-more={more}
      className={cn("relative w-full overflow-x-auto", scrollLabel && "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring")}
      {...(scrollLabel ? { tabIndex: 0, role: "region", "aria-label": scrollLabel } : {})}
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-[13px] leading-5", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "h-10 border-b transition-colors hover:bg-muted/30 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "type-label h-10 px-2 text-left align-middle whitespace-nowrap text-muted-foreground first:pl-0 last:pr-0 [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-2 align-middle whitespace-nowrap first:pl-0 last:pr-0 [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
