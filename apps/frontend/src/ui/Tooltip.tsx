"use client";

import type { ReactElement } from "react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Tooltip({
  label,
  children,
}: {
  label: string;
  children: ReactElement;
}) {
  return (
    <TooltipPrimitive.Provider>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content {...stylex.props(ui.menu)}>{label}</TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
