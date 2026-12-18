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
        // Variant C §B control scale: 36px secondary / 40px primary, 34px toolbar, 32px compact; 44×44px mobile/coarse.
        default:
          "h-9 gap-1.5 px-3 text-sm has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5 max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        xs: "h-8 gap-1 rounded-[min(var(--radius-md),10px)] px-2.5 text-[13px] in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3 max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        sm: "h-[34px] gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[13px] in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5 max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        lg: "h-10 gap-1.5 px-4 text-sm has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        icon: "relative size-8 sm:size-9 [&_svg:not([class*='size-'])]:size-3.5 max-sm:after:absolute max-sm:after:-inset-[7px] sm:pointer-coarse:after:absolute sm:pointer-coarse:after:-inset-[5px]",
        "icon-xs":
          "relative size-6 sm:size-8 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-md [&_svg:not([class*='size-'])]:size-3 max-sm:after:absolute max-sm:after:-inset-[11px] sm:pointer-coarse:after:absolute sm:pointer-coarse:after:-inset-[7px]",
        "icon-sm":
          "relative size-7 sm:size-[34px] rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-md [&_svg:not([class*='size-'])]:size-3.5 max-sm:after:absolute max-sm:after:-inset-[9px] sm:pointer-coarse:after:absolute sm:pointer-coarse:after:-inset-[6px]",
        "icon-lg": "relative size-9 sm:size-10 max-sm:after:absolute max-sm:after:-inset-[5px] sm:pointer-coarse:after:absolute sm:pointer-coarse:after:-inset-[3px]",
      },
    },
    compoundVariants: [
      {
        variant: "default",
        size: "default",
        className: "h-10 px-4 text-sm",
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
