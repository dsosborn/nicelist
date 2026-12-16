import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Separator() {
  return <hr {...stylex.props(ui.separator)} />;
}
