import type { ElementType, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

type BoxProps = {
  as?: ElementType;
  children?: ReactNode;
} & React.HTMLAttributes<HTMLElement>;

export function Box({ as, children, ...props }: BoxProps) {
  const Tag = as ?? "div";
  return (
    <Tag {...props} {...stylex.props(ui.box)}>
      {children}
    </Tag>
  );
}
