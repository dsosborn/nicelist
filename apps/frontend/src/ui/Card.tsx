import type { ElementType, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Card({
  as,
  children,
  ...props
}: {
  as?: ElementType;
  children?: ReactNode;
} & React.HTMLAttributes<HTMLElement> &
  React.FormHTMLAttributes<HTMLFormElement>) {
  const Tag = as ?? "div";
  return (
    <Tag {...props} {...stylex.props(ui.card)}>
      {children}
    </Tag>
  );
}
