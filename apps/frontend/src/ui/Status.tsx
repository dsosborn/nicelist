import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

const tones = {
  open: ui.statusOpen,
  taken: ui.statusTaken,
  bought: ui.statusBought,
} as const;

export function Status({
  tone,
  children,
}: {
  tone: keyof typeof tones;
  children?: ReactNode;
}) {
  return <p {...stylex.props(ui.status, tones[tone])}>{children}</p>;
}
