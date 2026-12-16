import type { ElementType, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

type ContainerProps = {
  as?: ElementType;
  children?: ReactNode;
} & React.HTMLAttributes<HTMLElement>;

export function Container({ as, children, ...props }: ContainerProps) {
  const Tag = as ?? "div";
  const id = props.id ?? (Tag === "main" ? "main" : undefined);
  return (
    <Tag {...props} id={id} {...stylex.props(ui.page)}>
      {children}
    </Tag>
  );
}
