import type { Meta, StoryObj } from "@storybook/react-vite";
import * as stylex from "@stylexjs/stylex";
import { space } from "@/ui/tokens.stylex";
import { ui } from "@/ui/styles";

const bars = stylex.create({
  xs: { width: space.xs },
  sm: { width: space.sm },
  md: { width: space.md },
  lg: { width: space.lg },
  xl: { width: space.xl },
});

const meta = {
  title: "Foundations/Space",
  tags: ["autodocs"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const steps = [
  ["xs", "0.25rem"],
  ["sm", "0.5rem"],
  ["md", "0.75rem"],
  ["lg", "1rem"],
  ["xl", "1.25rem"],
] as const;

export const Scale: Story = {
  render: () => (
    <div {...stylex.props(ui.stack)}>
      {steps.map(([name, label]) => (
        <div key={name} {...stylex.props(ui.row)}>
          <div {...stylex.props(ui.spaceBlock, bars[name])} />
          <span>
            {name} · {label}
          </span>
        </div>
      ))}
    </div>
  ),
};
