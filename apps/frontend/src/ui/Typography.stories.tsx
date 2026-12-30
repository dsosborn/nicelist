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
    fontFamily: font.displayFamily,
    fontSize: font.titleSize,
    fontWeight: font.titleWeight,
    lineHeight: font.titleLine,
  },
  mono: {
    fontFamily: font.monoFamily,
    fontSize: font.smSize,
    lineHeight: font.smLine,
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
      <p {...stylex.props(samples.title)}>Title · Newsreader · 2.5rem · weight 500</p>
      <p {...stylex.props(samples.body)}>Body · Plus Jakarta Sans · 1rem</p>
      <p {...stylex.props(samples.status)}>Status · 1rem · weight 600</p>
      <p {...stylex.props(samples.mono)}>$18.42 · IBM Plex Mono</p>
    </div>
  ),
};
