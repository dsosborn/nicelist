import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Spacer() {
  return <span {...stylex.props(ui.push)} />;
}
