import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} {...stylex.props(ui.input)} />;
}
