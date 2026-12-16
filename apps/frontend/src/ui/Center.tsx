import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Center({
  children,
  ...props
}: { children?: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...props} {...stylex.props(ui.center)}>
      {children}
    </div>
  );
}
