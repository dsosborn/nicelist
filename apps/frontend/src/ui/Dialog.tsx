"use client";

import type { ReactElement, ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  dismissable = true,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  dismissable?: boolean;
}) {
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!dismissable && !next) return;
        onOpenChange?.(next);
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay {...stylex.props(ui.overlay)} />
        <DialogPrimitive.Content
          {...stylex.props(ui.dialog)}
          onEscapeKeyDown={(event) => {
            if (!dismissable) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (!dismissable) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (!dismissable) event.preventDefault();
          }}
        >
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

export function DialogDismiss({ children }: { children: ReactElement }) {
  return <DialogPrimitive.Close asChild>{children}</DialogPrimitive.Close>;
}
