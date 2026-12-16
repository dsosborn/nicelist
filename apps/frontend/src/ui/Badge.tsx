import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Badge({ children }: { children?: ReactNode }) {
  return <span {...stylex.props(ui.badge)}>{children}</span>;
}
