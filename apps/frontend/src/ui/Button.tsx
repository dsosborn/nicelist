import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

type ButtonProps = {
  variant?: "solid" | "quiet";
  href?: string;
  children?: ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "href"> &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "type">;

export function Button({
  variant = "solid",
  href,
  children,
  ref,
  ...props
}: ButtonProps & { ref?: React.Ref<HTMLButtonElement | HTMLAnchorElement> }) {
  const look = stylex.props(variant === "quiet" ? ui.quiet : ui.solid);
  if (typeof href === "string" && href) {
    return (
      <a ref={ref as React.Ref<HTMLAnchorElement>} href={href} {...look} {...props}>
        {children}
      </a>
    );
  }
  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      type="button"
      {...look}
      {...props}
    >
      {children}
    </button>
  );
}
