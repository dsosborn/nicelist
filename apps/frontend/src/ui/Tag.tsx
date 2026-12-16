import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Tag({
  children,
  onRemove,
}: {
  children?: ReactNode;
  onRemove?: () => void;
}) {
  const name = typeof children === "string" ? children : "tag";
  return (
    <span {...stylex.props(ui.badge)}>
      {children}
      {onRemove ? (
        <button type="button" aria-label={`Remove ${name}`} onClick={onRemove}>
          ×
        </button>
      ) : null}
    </span>
  );
}
