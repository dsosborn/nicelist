import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Grid({
  columns = 1,
  children,
  ...props
}: {
  columns?: 1 | 2 | 3;
  children?: ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      {...stylex.props(
        ui.grid,
        columns === 2 && ui.cols2,
        columns === 3 && ui.cols3,
      )}
    >
      {children}
    </div>
  );
}
