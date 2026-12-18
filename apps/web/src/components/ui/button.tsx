import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonCva = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring select-none focus-visible:border-ring active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-ochre aria-invalid:ring-3 aria-invalid:ring-ochre/20 aria-invalid:focus-visible:border-ring [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80 disabled:border-border disabled:bg-raised disabled:text-muted-foreground disabled:opacity-100",
        outline:
          "border-(color:--control-border) bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground ",
        // Hairline, not a filled block (Ikram, 9 Dec 2026): the primary is the one solid button on a screen.
        secondary:
          "border-(color:--control-border-quiet) bg-transparent text-foreground hover:bg-raised aria-expanded:bg-raised",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground ",
        destructive:
          "border-(color:--control-border) bg-background text-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        // 28px with 13px text from md, so a button never outweighs the 13px text around it (Ikram, 9 Dec 2026).
        // Phones keep 32px for touch. Under [data-design="premium"] (Option B compact desktop): 30px secondary / 32px primary, 28px toolbar/icon, 44px mobile/coarse.
        default:
          "h-8 gap-1.5 px-2.5 text-[13px] md:h-7 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5 in-data-[design=premium]:h-[30px] in-data-[design=premium]:md:h-[30px] in-data-[design=premium]:px-2.5 in-data-[design=premium]:text-[13px] in-data-[design=premium]:max-sm:min-h-11 in-data-[design=premium]:max-sm:min-w-11 in-data-[design=premium]:pointer-coarse:min-h-11 in-data-[design=premium]:pointer-coarse:min-w-11",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3 in-data-[design=premium]:h-[26px] in-data-[design=premium]:md:h-[26px] in-data-[design=premium]:px-2 in-data-[design=premium]:text-[13px] in-data-[design=premium]:max-sm:min-h-11 in-data-[design=premium]:max-sm:min-w-11 in-data-[design=premium]:pointer-coarse:min-h-11 in-data-[design=premium]:pointer-coarse:min-w-11",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-xs md:h-6 in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5 in-data-[design=premium]:h-7 in-data-[design=premium]:md:h-7 in-data-[design=premium]:px-2 in-data-[design=premium]:text-[13px] in-data-[design=premium]:max-sm:min-h-11 in-data-[design=premium]:max-sm:min-w-11 in-data-[design=premium]:pointer-coarse:min-h-11 in-data-[design=premium]:pointer-coarse:min-w-11",
        lg: "h-9 gap-1.5 px-2.5 text-[13px] md:h-8 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 in-data-[design=premium]:h-8 in-data-[design=premium]:md:h-8 in-data-[design=premium]:px-3 in-data-[design=premium]:text-[13px] in-data-[design=premium]:max-sm:min-h-11 in-data-[design=premium]:max-sm:min-w-11 in-data-[design=premium]:pointer-coarse:min-h-11 in-data-[design=premium]:pointer-coarse:min-w-11",
        icon: "size-8 md:size-7 [&_svg:not([class*='size-'])]:size-3.5 in-data-[design=premium]:relative in-data-[design=premium]:sm:size-7 in-data-[design=premium]:md:size-7 in-data-[design=premium]:max-sm:after:absolute in-data-[design=premium]:max-sm:after:-inset-[7px] in-data-[design=premium]:sm:pointer-coarse:after:absolute in-data-[design=premium]:sm:pointer-coarse:after:-inset-[9px]",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-md [&_svg:not([class*='size-'])]:size-3 in-data-[design=premium]:relative in-data-[design=premium]:sm:size-6 in-data-[design=premium]:md:size-6 in-data-[design=premium]:max-sm:after:absolute in-data-[design=premium]:max-sm:after:-inset-[11px] in-data-[design=premium]:sm:pointer-coarse:after:absolute in-data-[design=premium]:sm:pointer-coarse:after:-inset-[11px]",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-md md:size-6 [&_svg:not([class*='size-'])]:size-3.5 in-data-[design=premium]:relative in-data-[design=premium]:sm:size-[26px] in-data-[design=premium]:md:size-[26px] in-data-[design=premium]:max-sm:after:absolute in-data-[design=premium]:max-sm:after:-inset-[9px] in-data-[design=premium]:sm:pointer-coarse:after:absolute in-data-[design=premium]:sm:pointer-coarse:after:-inset-[10px]",
        "icon-lg": "size-9 md:size-8 in-data-[design=premium]:relative in-data-[design=premium]:sm:size-8 in-data-[design=premium]:md:size-8 in-data-[design=premium]:max-sm:after:absolute in-data-[design=premium]:max-sm:after:-inset-[5px] in-data-[design=premium]:sm:pointer-coarse:after:absolute in-data-[design=premium]:sm:pointer-coarse:after:-inset-[7px]",
      },
    },
    compoundVariants: [
      {
        variant: "default",
        size: "default",
        className: "in-data-[design=premium]:h-8 in-data-[design=premium]:md:h-8 in-data-[design=premium]:px-3 in-data-[design=premium]:text-[13px]",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonCva>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  )
}

/**
 * The button's classes, merged, so a link styled as a button gets the same border as a button
 * (cva alone keeps the base `border-transparent` beside the variant's border colour).
 */
function buttonVariants(props?: Parameters<typeof buttonCva>[0]): string {
  return cn(buttonCva(props))
}

export { Button, buttonVariants }
