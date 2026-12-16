import type { ElementType, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

type StackProps = {
  as?: ElementType;
  children?: ReactNode;
} & React.HTMLAttributes<HTMLElement> &
  React.FormHTMLAttributes<HTMLFormElement>;

export function Stack({ as, children, ...props }: StackProps) {
  const Tag = as ?? "div";
  return (
    <Tag {...props} {...stylex.props(ui.stack)}>
      {children}
    </Tag>
  );
}
