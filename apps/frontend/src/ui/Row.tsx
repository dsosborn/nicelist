import type { ElementType, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

type RowProps = {
  as?: ElementType;
  push?: boolean;
  children?: ReactNode;
} & React.HTMLAttributes<HTMLElement> &
  React.FormHTMLAttributes<HTMLFormElement>;

export function Row({ as, push = false, children, ...props }: RowProps) {
  const Tag = as ?? "div";
  return (
    <Tag {...props} {...stylex.props(ui.row, push && ui.push)}>
      {children}
    </Tag>
  );
}
