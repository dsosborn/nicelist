import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Fieldset({
  legend,
  children,
}: {
  legend: string;
  children?: ReactNode;
}) {
  return (
    <fieldset {...stylex.props(ui.fieldset, ui.stack)}>
      <legend>{legend}</legend>
      {children}
    </fieldset>
  );
}
