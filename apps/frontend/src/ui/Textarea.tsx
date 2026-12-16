import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} {...stylex.props(ui.input)} />;
}
