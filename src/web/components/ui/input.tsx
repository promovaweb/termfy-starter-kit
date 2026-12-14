/**
 * Text field, textarea and label of the web interface. Fields share one
 * recipe: card surface, input border (3:1 against the card), primary ring
 * on focus, red border and message when `aria-invalid` is set.
 */
import { Label as LabelPrimitive } from "radix-ui";
import { cloneElement, forwardRef, isValidElement, type ComponentPropsWithoutRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/** Shared classes of text fields. */
export const fieldClass =
  "w-full min-w-0 rounded-md border border-input bg-card px-3 text-body text-foreground shadow-raised outline-none transition-[border-color,box-shadow] duration-(--dur-micro) placeholder:text-muted-foreground hover:border-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger-foreground aria-invalid:focus-visible:ring-danger/25";

/** Single-line text field. */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, type, ...props }, ref) {
  return <input ref={ref} type={type ?? "text"} className={cn(fieldClass, "h-9", className)} {...props} />;
});

/** Multi-line text field. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(fieldClass, "min-h-20 py-2 leading-5", className)} {...props} />;
});

/** Field label. */
export function Label({ className, ...props }: ComponentPropsWithoutRef<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root className={cn("text-meta font-medium text-foreground", className)} {...props} />;
}

/**
 * Label, description, control and error stacked (redesign 1.1): the
 * description sits right under the label, where the eye lands before
 * typing, and the error below the control. `hint` is the older name of
 * `description`. Both are linked to the control with aria-describedby
 * when the child is a single element.
 */
export function Field({ label, htmlFor, hint, description, error, children, className, optional }: { label: string; htmlFor: string; hint?: ReactNode; description?: ReactNode; error?: string; children: ReactNode; className?: string; optional?: boolean }) {
  const text = description ?? hint;
  const ids = [text ? `${htmlFor}-hint` : "", error ? `${htmlFor}-error` : ""].filter(Boolean).join(" ");
  const control =
    ids && isValidElement<{ "aria-describedby"?: string; "aria-invalid"?: boolean }>(children)
      ? cloneElement(children, { "aria-describedby": [children.props["aria-describedby"], ids].filter(Boolean).join(" "), ...(error ? { "aria-invalid": true } : {}) })
      : children;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-col gap-0.5">
        <Label htmlFor={htmlFor}>
          {label}
          {optional ? <span className="ml-1.5 font-normal text-muted-foreground">optional</span> : null}
        </Label>
        {text ? (
          <p id={`${htmlFor}-hint`} className="max-w-measure text-meta text-muted-foreground text-pretty">{text}</p>
        ) : null}
      </div>
      {control}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-meta text-danger-foreground">{error}</p>
      ) : null}
    </div>
  );
}
