import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

const levels = {
  1: "h1",
  2: "h2",
  3: "h3",
  4: "h4",
  5: "h5",
  6: "h6",
} as const;

export function Heading({
  level = 1,
  children,
  ...props
}: {
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  children?: ReactNode;
} & React.HTMLAttributes<HTMLHeadingElement>) {
  const Tag = levels[level];
  return (
    <Tag {...props} {...stylex.props(level === 1 ? ui.title : ui.heading)}>
      {children}
    </Tag>
  );
}
