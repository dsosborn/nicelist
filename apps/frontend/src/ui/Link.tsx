import type { ReactNode } from "react";
import NextLink from "next/link";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

type LinkProps = {
  href: string;
  variant?: "nav" | "brand";
  external?: boolean;
  children?: ReactNode;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">;

export function Link({
  href,
  variant = "nav",
  external = false,
  children,
  ...props
}: LinkProps) {
  const look = stylex.props(variant === "brand" ? ui.brand : ui.nav);
  if (external || /^https?:\/\//.test(href)) {
    return (
      <a href={href} {...props} {...look}>
        {children}
      </a>
    );
  }
  return (
    <NextLink href={href} {...props} {...look}>
      {children}
    </NextLink>
  );
}
