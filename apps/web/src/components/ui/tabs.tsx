"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "group/tabs flex gap-2 data-horizontal:flex-col",
        className
      )}
      {...props}
    />
  )
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center rounded-md p-[3px] text-muted-foreground group-data-horizontal/tabs:h-8 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none in-data-[design=premium]:max-w-full in-data-[design=premium]:flex-wrap in-data-[design=premium]:data-[variant=line]:group-data-horizontal/tabs:h-auto in-data-[design=premium]:data-[variant=line]:group-data-horizontal/tabs:min-h-9 in-data-[design=premium]:max-sm:data-[variant=line]:group-data-horizontal/tabs:min-h-11 in-data-[design=premium]:pointer-coarse:data-[variant=line]:group-data-horizontal/tabs:min-h-11 in-data-[design=premium]:data-[variant=default]:group-data-horizontal/tabs:h-[30px] in-data-[design=premium]:data-[variant=default]:max-sm:group-data-horizontal/tabs:h-auto in-data-[design=premium]:data-[variant=default]:pointer-coarse:group-data-horizontal/tabs:h-auto",
  {
    variants: {
      variant: {
        default: "bg-muted",
        line: "gap-4 max-sm:gap-2 border-b border-border bg-transparent p-0",
      },
    },
    defaultVariants: {
      variant: "line",
    },
  }
)

function TabsList({
  className,
  variant = "line",
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-all group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring in-data-[design=premium]:px-2.5 in-data-[design=premium]:text-[13px] in-data-[design=premium]:group-data-[variant=line]/tabs-list:min-h-9 in-data-[design=premium]:group-data-[variant=line]/tabs-list:min-w-9 in-data-[design=premium]:max-sm:group-data-[variant=line]/tabs-list:min-h-11 in-data-[design=premium]:max-sm:group-data-[variant=line]/tabs-list:min-w-11 in-data-[design=premium]:pointer-coarse:group-data-[variant=line]/tabs-list:min-h-11 in-data-[design=premium]:pointer-coarse:group-data-[variant=line]/tabs-list:min-w-11 in-data-[design=premium]:group-data-[variant=line]/tabs-list:rounded-none in-data-[design=premium]:max-sm:min-h-11 in-data-[design=premium]:max-sm:min-w-11 in-data-[design=premium]:pointer-coarse:min-h-11 in-data-[design=premium]:pointer-coarse:min-w-11 in-data-[design=premium]:focus-visible:border-transparent in-data-[design=premium]:focus-visible:ring-0 in-data-[design=premium]:focus-visible:outline-solid in-data-[design=premium]:focus-visible:outline-2 in-data-[design=premium]:focus-visible:outline-offset-2 in-data-[design=premium]:focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 aria-disabled:pointer-events-none aria-disabled:opacity-50 group-data-[variant=default]/tabs-list:data-active:shadow-sm group-data-[variant=line]/tabs-list:data-active:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent ",
        "data-active:bg-background data-active:text-foreground ",
        "after:absolute after:bg-primary after:opacity-0 after:transition-opacity group-data-horizontal/tabs:after:inset-x-0 group-data-horizontal/tabs:after:bottom-[-1px] group-data-horizontal/tabs:after:h-0.5 group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-1 group-data-vertical/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:data-active:after:opacity-100",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 rounded-sm text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }
