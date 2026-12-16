import type { Meta, StoryObj } from "@storybook/react-vite";
import * as stylex from "@stylexjs/stylex";
import { font } from "@/ui/tokens.stylex";
import { ui } from "@/ui/styles";

const samples = stylex.create({
  body: {
    fontFamily: font.family,
    fontSize: font.bodySize,
  },
  title: {
    fontFamily: font.family,
    fontSize: font.titleSize,
    fontWeight: font.titleWeight,
  },
  status: {
    fontFamily: font.family,
    fontSize: font.bodySize,
    fontWeight: font.statusWeight,
  },
});

const meta = {
  title: "Foundations/Typography",
  tags: ["autodocs"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Scale: Story = {
  render: () => (
    <div {...stylex.props(ui.stack)}>
      <p {...stylex.props(samples.title)}>Title · 2.5rem · weight 500</p>
      <p {...stylex.props(samples.body)}>Body · 1rem · system font</p>
      <p {...stylex.props(samples.status)}>Status · 1rem · weight 600</p>
    </div>
  ),
};
