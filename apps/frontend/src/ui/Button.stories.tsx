import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/ui/Button";

const meta = {
  title: "Buttons/Button",
  component: Button,
  tags: ["autodocs"],
  args: { children: "Save", variant: "solid" },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Solid: Story = {};

export const Quiet: Story = {
  args: { variant: "quiet", children: "Reveal" },
};

export const Link: Story = {
  args: { href: "https://example.com", children: "Buy", variant: "solid" },
};
