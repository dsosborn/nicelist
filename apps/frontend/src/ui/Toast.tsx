"use client";

import { Toast as ToastPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { Button } from "@/ui/Button";
import { ui } from "@/ui/styles";

export function Toast({
  open,
  onOpenChange,
  title,
  description,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
}) {
  return (
    <ToastPrimitive.Provider>
      <ToastPrimitive.Root
        open={open}
        onOpenChange={onOpenChange}
        {...stylex.props(ui.card)}
      >
        <ToastPrimitive.Title>{title}</ToastPrimitive.Title>
        {description ? <ToastPrimitive.Description>{description}</ToastPrimitive.Description> : null}
        <ToastPrimitive.Close asChild>
          <Button variant="quiet">Dismiss</Button>
        </ToastPrimitive.Close>
      </ToastPrimitive.Root>
      <ToastPrimitive.Viewport />
    </ToastPrimitive.Provider>
  );
}
