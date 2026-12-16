import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

type IconButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  "aria-label": string;
  variant?: "solid" | "quiet";
  children?: ReactNode;
};

export function IconButton({
  variant = "quiet",
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      {...props}
      {...stylex.props(variant === "solid" ? ui.solid : ui.quiet, ui.iconButton)}
    >
      {children}
    </button>
  );
}
