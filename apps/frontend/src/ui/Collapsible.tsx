"use client";

import type { ReactNode } from "react";
import { Collapsible as CollapsiblePrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { Button } from "@/ui/Button";
import { ui } from "@/ui/styles";

export function Collapsible({
  label,
  children,
  open,
  onOpenChange,
}: {
  label: string;
  children?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <CollapsiblePrimitive.Root open={open} onOpenChange={onOpenChange}>
      <CollapsiblePrimitive.Trigger asChild>
        <Button variant="quiet">{label}</Button>
      </CollapsiblePrimitive.Trigger>
      <CollapsiblePrimitive.Content {...stylex.props(ui.stack)}>
        {children}
      </CollapsiblePrimitive.Content>
    </CollapsiblePrimitive.Root>
  );
}
