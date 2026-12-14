/**
 * Switch and checkbox of the web interface over Radix. The switch thumb
 * slides with transform only; the checkbox shows a check or a dash
 * (indeterminate) so the state never rests on color alone.
 */
import { Check, Minus } from "lucide-react";
import { Checkbox as C, Switch as S } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/utils";

/** On and off toggle. */
export function Switch({ className, ...props }: ComponentPropsWithoutRef<typeof S.Root>) {
  return (
    <S.Root
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-input p-0.5 transition-colors duration-(--dur-micro) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary",
        className,
      )}
      {...props}
    >
      <S.Thumb className="block size-4 rounded-full bg-card shadow-raised transition-transform duration-(--dur-short) ease-out data-[state=checked]:translate-x-4" />
    </S.Root>
  );
}

/** Checkbox with checked and indeterminate marks. */
export function Checkbox({ className, ...props }: ComponentPropsWithoutRef<typeof C.Root>) {
  return (
    <C.Root
      className={cn(
        "peer inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input bg-card text-primary-foreground transition-colors duration-(--dur-micro) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary",
        className,
      )}
      {...props}
    >
      <C.Indicator className="group">
        <Check className="size-3.5 group-data-[state=indeterminate]:hidden" strokeWidth={3} aria-hidden />
        <Minus className="hidden size-3.5 group-data-[state=indeterminate]:block" strokeWidth={3} aria-hidden />
      </C.Indicator>
    </C.Root>
  );
}
