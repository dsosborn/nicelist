import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function NativeSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} {...stylex.props(ui.input)} />;
}
