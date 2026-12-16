import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Skeleton({ label = "Loading" }: { label?: string }) {
  return <div role="status" aria-label={label} {...stylex.props(ui.skeleton)} />;
}
