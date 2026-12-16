"use client";

import type { ReactElement } from "react";
import { AlertDialog } from "@/ui/AlertDialog";

export function ConfirmDialog({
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
  onConfirm: () => void;
  children: ReactElement;
}) {
  return (
    <AlertDialog
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      keepLabel={keepLabel}
      onConfirm={onConfirm}
    >
      {children}
    </AlertDialog>
  );
}
