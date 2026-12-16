"use client";

import type { ReactNode } from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { Button } from "@/ui/Button";
import { ui } from "@/ui/styles";

export function Popover({
  label,
  children,
}: {
  label: string;
  children?: ReactNode;
}) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger asChild>
        <Button variant="quiet">{label}</Button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content {...stylex.props(ui.menu)}>{children}</PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
