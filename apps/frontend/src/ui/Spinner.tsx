import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";
import { VisuallyHidden } from "@/ui/VisuallyHidden";

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span role="status" {...stylex.props(ui.spinner)}>
      <VisuallyHidden>{label}</VisuallyHidden>
    </span>
  );
}
