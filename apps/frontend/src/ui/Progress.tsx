import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Progress({
  value,
  max = 100,
  label,
}: {
  value: number;
  max?: number;
  label: string;
}) {
  return (
    <progress
      aria-label={label}
      value={value}
      max={max}
      {...stylex.props(ui.progress)}
    />
  );
}
