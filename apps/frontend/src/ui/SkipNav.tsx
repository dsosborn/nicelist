import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function SkipNav({ href = "#main" }: { href?: string }) {
  return (
    <a href={href} {...stylex.props(ui.skip)}>
      Skip to content
    </a>
  );
}
