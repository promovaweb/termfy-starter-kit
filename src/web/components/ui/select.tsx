/**
 * Select of the web interface over Radix Select: trigger with the field
 * recipe, popover list with check mark on the chosen item.
 */
import { Check, ChevronDown } from "lucide-react";
import { Select as S } from "radix-ui";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { fieldClass } from "./input";

/** One option of the select. */
export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

/** Props of the select. */
export interface SelectProps extends Omit<ComponentPropsWithoutRef<typeof S.Root>, "children"> {
  options: SelectOption[];
  placeholder?: string;
  id?: string;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}

/** Single-choice select. */
export function Select({ options, placeholder, id, className, "aria-label": ariaLabel, "aria-describedby": ariaDescribedBy, ...props }: SelectProps) {
  return (
    <S.Root {...props}>
      <S.Trigger id={id} aria-label={ariaLabel} aria-describedby={ariaDescribedBy} className={cn(fieldClass, "flex h-9 items-center justify-between gap-2 text-left data-placeholder:text-muted-foreground", className)}>
        <S.Value placeholder={placeholder} />
        <S.Icon asChild>
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={4} className="anim-pop z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-overlay">
          <S.Viewport className="p-1">
            {options.map((o) => (
              <S.Item
                key={o.value}
                value={o.value}
                disabled={o.disabled}
                className="relative flex h-8 cursor-default select-none items-center rounded-sm pr-2 pl-7 text-body outline-none data-disabled:opacity-50 data-highlighted:bg-muted"
              >
                <S.ItemIndicator className="absolute left-2 inline-flex">
                  <Check className="size-4 text-accent-foreground" aria-hidden />
                </S.ItemIndicator>
                <S.ItemText>{o.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
