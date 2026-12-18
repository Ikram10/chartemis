import * as React from "react";
import { cn } from "@/lib/utils";

/** A multi-line field styled like Input: solid focus outline, ochre when invalid (Q27). */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "type-body w-full min-w-0 resize-y rounded-md border border-input bg-transparent px-2.5 py-2 transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-ochre aria-invalid:ring-3 aria-invalid:ring-ochre/20 aria-invalid:focus-visible:border-ring in-data-[design=premium]:min-h-[112px] in-data-[design=premium]:px-3 in-data-[design=premium]:py-2.5 in-data-[design=premium]:max-sm:rounded-[10px] in-data-[design=premium]:max-sm:text-base in-data-[design=premium]:pointer-coarse:rounded-[10px] in-data-[design=premium]:pointer-coarse:text-base",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
