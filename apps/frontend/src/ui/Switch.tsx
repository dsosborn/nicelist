"use client";

import { useId } from "react";
import { Switch as SwitchPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Switch({
  label,
  checked,
  onCheckedChange,
  disabled,
}: {
  label: string;
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} {...stylex.props(ui.row)}>
      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        {...stylex.props(ui.switchRoot, checked && ui.switchOn)}
      >
        <SwitchPrimitive.Thumb {...stylex.props(ui.switchThumb, checked && ui.switchThumbOn)} />
      </SwitchPrimitive.Root>
      {label}
    </label>
  );
}
