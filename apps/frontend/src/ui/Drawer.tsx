"use client";

import type { ReactElement, ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Drawer({
  title,
  description,
  trigger,
  children,
  open,
  onOpenChange,
}: {
  title: string;
  description?: string;
  trigger: ReactElement;
  children?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay {...stylex.props(ui.overlay)} />
        <DialogPrimitive.Content {...stylex.props(ui.drawer)}>
          <DialogPrimitive.Title {...stylex.props(ui.heading)}>{title}</DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description {...stylex.props(ui.lede)}>
              {description}
            </DialogPrimitive.Description>
          ) : (
            <DialogPrimitive.Description {...stylex.props(ui.hidden)}>
              {title}
            </DialogPrimitive.Description>
          )}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
