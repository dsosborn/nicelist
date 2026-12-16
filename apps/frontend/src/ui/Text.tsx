import type { ElementType, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Text({
  as,
  tone = "default",
  children,
  ...props
}: {
  as?: ElementType;
  tone?: "default" | "muted" | "error";
  children?: ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  const Tag = as ?? "p";
  return (
    <Tag
      {...props}
      {...stylex.props(
        tone === "error" ? ui.error : tone === "muted" ? ui.muted : ui.note,
      )}
    >
      {children}
    </Tag>
  );
}
