/**
 * Button of the web interface, shadcn pattern with cva variants. `primary`
 * is the one solid primary action per region; `destructive` is the solid
 * red reserved for confirmed deletions. Every variant has hover, active,
 * focus-visible, disabled and loading states.
 */
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/** Variants of the button. */
export const buttonVariants = cva(
  "relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-[background-color,color,border-color,box-shadow,transform] duration-(--dur-micro) ease-out active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground shadow-raised hover:bg-primary-hover",
        secondary: "border border-border bg-card text-foreground shadow-raised hover:bg-muted",
        ghost: "text-foreground hover:bg-muted",
        destructive: "bg-danger text-danger-contrast shadow-raised hover:opacity-90",
        "destructive-outline": "border border-border bg-card text-danger-foreground hover:bg-danger-soft",
        link: "h-auto px-0 text-accent-foreground underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-8 px-2.5 text-meta",
        md: "h-9 px-3.5 text-body",
        lg: "h-10 px-4 text-body",
        icon: "size-9",
        "icon-sm": "size-8",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

/** Props of the button. `asChild` renders the child (a link) with button styles. */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner, sets aria-busy and blocks clicks. */
  loading?: boolean;
}

/** Accessible button; always sets an explicit `type`. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild, type, loading, disabled, children, ...props },
  ref,
) {
  if (asChild) {
    return <Slot.Root ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props}>{children}</Slot.Root>;
  }
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden /> : null}
      {children}
    </button>
  );
});
