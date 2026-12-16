import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Alert({
  children,
  ...props
}: { children?: ReactNode } & React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p role="alert" {...props} {...stylex.props(ui.error)}>
      {children}
    </p>
  );
}
