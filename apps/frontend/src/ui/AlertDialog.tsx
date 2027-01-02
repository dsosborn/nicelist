"use client";

import { useState, type ReactElement } from "react";
import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { Button } from "@/ui/Button";
import { Row } from "@/ui/Row";
import { ui } from "@/ui/styles";

export function AlertDialog({
  title,
  description,
  confirmLabel,
  keepLabel = "Keep it",
  onConfirm,
  children,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  keepLabel?: string;
  onConfirm: () => void | Promise<void>;
  children: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  return (
    <AlertDialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) setError("");
      }}
    >
      <AlertDialogPrimitive.Trigger asChild>{children}</AlertDialogPrimitive.Trigger>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay {...stylex.props(ui.overlay)} />
        <AlertDialogPrimitive.Content {...stylex.props(ui.dialog)}>
          <AlertDialogPrimitive.Title {...stylex.props(ui.heading)}>{title}</AlertDialogPrimitive.Title>
          <AlertDialogPrimitive.Description {...stylex.props(ui.lede)}>{description}</AlertDialogPrimitive.Description>
          {error ? (
            <p role="alert" {...stylex.props(ui.error)}>
              {error}
            </p>
          ) : null}
          <Row>
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="quiet" autoFocus disabled={pending}>
                {keepLabel}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <Button
              type="button"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                setError("");
                try {
                  await onConfirm();
                  setOpen(false);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not do that.");
                } finally {
                  setPending(false);
                }
              }}
            >
              {pending ? "Working…" : confirmLabel}
            </Button>
          </Row>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
