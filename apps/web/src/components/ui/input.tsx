import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-ochre aria-invalid:ring-3 aria-invalid:ring-ochre/20 aria-invalid:focus-visible:border-ring md:text-sm in-data-[design=premium]:h-[38px] in-data-[design=premium]:px-3 in-data-[design=premium]:tabular-nums in-data-[design=premium]:sm:text-sm in-data-[design=premium]:max-sm:h-11 in-data-[design=premium]:max-sm:rounded-[10px] in-data-[design=premium]:max-sm:text-base in-data-[design=premium]:pointer-coarse:h-11 in-data-[design=premium]:pointer-coarse:rounded-[10px] in-data-[design=premium]:pointer-coarse:text-base ",
        className
      )}
      {...props}
    />
  )
}

export { Input }
