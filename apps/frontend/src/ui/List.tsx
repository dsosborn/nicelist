import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function List({ children }: { children?: ReactNode }) {
  return <ul {...stylex.props(ui.list)}>{children}</ul>;
}

export function ListItem({ children }: { children?: ReactNode }) {
  return <li>{children}</li>;
}
