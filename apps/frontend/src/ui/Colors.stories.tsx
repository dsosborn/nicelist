import type { Meta, StoryObj } from "@storybook/react-vite";
import * as stylex from "@stylexjs/stylex";
import { colors, darkTheme, lightTheme } from "@/ui/tokens.stylex";
import { ui } from "@/ui/styles";

const fills = stylex.create({
  background: { backgroundColor: colors.background },
  surface: { backgroundColor: colors.surface },
  foreground: { backgroundColor: colors.foreground },
  border: { backgroundColor: colors.border },
  borderStrong: { backgroundColor: colors.borderStrong },
  muted: { backgroundColor: colors.muted },
  accent: { backgroundColor: colors.accent },
  link: { backgroundColor: colors.link },
  solidBg: { backgroundColor: colors.solidBg },
  solidFg: { backgroundColor: colors.solidFg },
  error: { backgroundColor: colors.error },
  overlay: { backgroundColor: colors.overlay },
  statusOpen: { backgroundColor: colors.statusOpen },
  statusTaken: { backgroundColor: colors.statusTaken },
  statusBought: { backgroundColor: colors.statusBought },
  focus: { backgroundColor: colors.focus },
});

const names = Object.keys(fills) as (keyof typeof fills)[];

const meta = {
  title: "Foundations/Colors",
  tags: ["autodocs"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Palette: Story = {
  render: () => (
    <div {...stylex.props(ui.stack)}>
      <ThemeColumn theme={lightTheme} title="Light" />
      <ThemeColumn theme={darkTheme} title="Dark" />
    </div>
  ),
};

function ThemeColumn({
  theme,
  title,
}: {
  theme: typeof lightTheme;
  title: string;
}) {
  return (
    <section {...stylex.props(ui.card, theme)}>
      <h2 {...stylex.props(ui.heading)}>{title}</h2>
      <div {...stylex.props(ui.wrap)}>
        {names.map((name) => (
          <div key={name} {...stylex.props(ui.stack)}>
            <div {...stylex.props(ui.swatch, fills[name])} />
            <span>{name}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
