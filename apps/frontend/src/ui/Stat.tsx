import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div {...stylex.props(ui.stat)}>
      <div>{label}</div>
      <div {...stylex.props(ui.statValue)}>{value}</div>
    </div>
  );
}
