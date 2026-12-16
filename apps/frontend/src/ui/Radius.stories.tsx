import type { Meta, StoryObj } from "@storybook/react-vite";
import * as stylex from "@stylexjs/stylex";
import { radius } from "@/ui/tokens.stylex";
import { ui } from "@/ui/styles";

const shapes = stylex.create({
  control: { borderRadius: radius.control },
  card: { borderRadius: radius.card },
  pill: { borderRadius: radius.pill },
});

const meta = {
  title: "Foundations/Radius",
  tags: ["autodocs"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const steps = [
  ["control", "8px"],
  ["card", "12px"],
  ["pill", "999px"],
] as const;

export const Scale: Story = {
  render: () => (
    <div {...stylex.props(ui.row)}>
      {steps.map(([name, label]) => (
        <div key={name} {...stylex.props(ui.stack)}>
          <div {...stylex.props(ui.radiusBlock, shapes[name])} />
          <span>
            {name} · {label}
          </span>
        </div>
      ))}
    </div>
  ),
};
